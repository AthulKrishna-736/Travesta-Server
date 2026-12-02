import { Socket, Server as SocketIOServer } from "socket.io";
import { container, injectable } from "tsyringe";
import * as cookie from 'cookie';
import logger from "../../utils/logger";
import { TOKENS } from "../../constants/token";
import { ISendMessageUseCase, TChatSendMessage, TCreateChatMessage } from "../../domain/interfaces/model/chat.interface";
import { ISocketService } from "../../domain/interfaces/model/admin.interface";
import { IAuthService } from "../../domain/interfaces/services/authService.interface";
import { CHAT_ERROR_MESSAGES } from "../../constants/errorMessages";


@injectable()
export class SocketService implements ISocketService {
    constructor(private io: SocketIOServer) {
        this.registerMiddleware();
        this.trackEngineErrors();
        this.registerEvents();
    }

    get totalClients(): number {
        return this.io.engine.clientsCount;
    }

    private registerMiddleware() {
        this.io.use((socket: Socket, next) => {
            const cookieHeader = socket.handshake.headers.cookie;

            if (!cookieHeader) {
                return next();
            }

            const cookies = cookie.parse(cookieHeader);
            const accessToken = cookies['access_token'];

            if (!accessToken) {
                return next();
            }

            try {
                const authService = container.resolve<IAuthService>(TOKENS.AuthService);
                const decoded = authService.verifyAccessToken(accessToken)
                socket.data.user = decoded;
            } catch (error) {
                logger.error(`Socket jwt verify error: `, error);
            }

            next();
        });
    }

    private trackEngineErrors() {
        this.io.engine.on('connection_error', (err) => {
            logger.error(`error req: ${err.req}`);
            logger.error(`error code: ${err.code}`);
            logger.error(`error msg: ${err.message}`);
            logger.error(`error context: ${err.context}`);
        });
    }

    private registerEvents() {
        this.io.on("connection", async (socket: Socket) => {
            const user = socket.data.user;
            if (!user) {
                logger.warn("Unauthenticated socket rejected post-connection");
                socket.disconnect();
                return;
            }

            const { userId, role } = user;

            const SENDER_ROOM = `${role}_${userId}`;
            await socket.join(SENDER_ROOM)

            logger.info(JSON.stringify({
                event: "SOCKET_CONNECTED",
                socketId: socket.id,
                userId,
                role,
                room: SENDER_ROOM,
                rooms: [...socket.rooms],
            }));

            socket.on("typing", ({ toId, toRole }) => {
                const RECEIVER_ROOM = `${toRole}_${toId}`
                this.io.to(RECEIVER_ROOM).emit("typing", {
                    fromId: userId,
                    fromRole: role,
                });
            });

            socket.on("send_message", async (payload: TChatSendMessage) => {
                const RECEIVER_ROOM = `${payload.toRole}_${payload.toId}`
                try {
                    const createMessage: TCreateChatMessage = {
                        fromId: userId,
                        fromRole: role,
                        message: payload.message,
                        toId: payload.toId,
                        toRole: payload.toRole,
                    }

                    const message = await container.resolve<ISendMessageUseCase>(TOKENS.SendMessageUseCase).sendMessage(createMessage)
                    const isEmit = this.io.to(RECEIVER_ROOM).emit("receive_message", message)
                    logger.info(`Message From: ${role}, To: ${payload.toRole}, Has Emit: ${isEmit}`)
                } catch (error) {
                    logger.error(`Error while saving chat: ${error}`)
                    socket.emit("message_error", CHAT_ERROR_MESSAGES.createFail)
                }
            })
        })
    }
}