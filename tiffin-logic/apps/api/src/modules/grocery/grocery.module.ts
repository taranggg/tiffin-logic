import { Module } from '@nestjs/common';
import { GroceryController } from './grocery.controller.js';

@Module({ controllers: [GroceryController] })
export class GroceryModule {}
