import { Controller, Get, Param } from '@nestjs/common';
import type { Trip } from '@travel-companion/contracts';
import { TripsService } from './trips.service.js';

@Controller({ path: 'trips', version: '1' })
export class PublicTripsController {
  constructor(private readonly tripsService: TripsService) {}

  @Get('public/:id')
  getPublic(@Param('id') id: string): Promise<Trip> {
    return this.tripsService.getPublicTrip(id);
  }
}
