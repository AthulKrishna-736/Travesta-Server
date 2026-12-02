import { inject, injectable } from "tsyringe";
import { IGetAllAmenitiesUseCase } from "../../../domain/interfaces/model/amenities.interface";
import { TOKENS } from "../../../constants/token";
import { IAmenitiesRepository } from "../../../domain/interfaces/repositories/amenitiesRepo.interface";
import { AMENITIES_RES_MESSAGES } from "../../../constants/resMessages";
import { TResponseAmenityDTO } from "../../../interfaceAdapters/dtos/amenity.dto";
import { ResponseMapper } from "../../../utils/responseMapper";

@injectable()
export class GetAllAmenitiesUseCase implements IGetAllAmenitiesUseCase {
    constructor(
        @inject(TOKENS.AmenitiesRepository) private _amenitiesRepository: IAmenitiesRepository,
    ) { }

    async getAllAmenitiesUseCase(page: number, limit: number, type: string, search?: string, sortField?: string, sortOrder?: string): Promise<{ amenities: TResponseAmenityDTO[], message: string, total: number }> {

        const { amenities, total } = await this._amenitiesRepository.findAllAmenities(page, limit, type, search, sortField, sortOrder);

        if (!amenities || amenities.length == 0) {
            return { amenities: [], total: 0, message: AMENITIES_RES_MESSAGES.notFound }
        }

        const mappedAmenities = amenities.map(a => ResponseMapper.mapAmenityToResponseDTO(a));

        return {
            amenities: mappedAmenities,
            message: AMENITIES_RES_MESSAGES.getAll,
            total,
        };
    }
}