import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import type { Game, OfferPage, OfferWithServerTime } from '@dropvault/shared';
import { CatalogService } from './catalog.service.js';
import { ListOffersQueryDto } from './dto/list-offers-query.dto.js';

/** Public endpoints: no session needed. */
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('games')
  listGames(): Promise<Game[]> {
    return this.catalog.listGames();
  }

  @Get('offers')
  listOffers(@Query() query: ListOffersQueryDto): Promise<OfferPage> {
    return this.catalog.listOffers(query);
  }

  @Get('offers/:offerId')
  getOffer(@Param('offerId', ParseUUIDPipe) offerId: string): Promise<OfferWithServerTime> {
    return this.catalog.getOffer(offerId);
  }
}
