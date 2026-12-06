import { Module } from '@nestjs/common';
import { IngredientsController } from './ingredients.controller.js';

@Module({ controllers: [IngredientsController] })
export class IngredientsModule {}
