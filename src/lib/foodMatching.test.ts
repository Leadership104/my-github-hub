/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { placeMatchesCuisine, placeMatchesFoodDrink } from './foodMatching';
test('French cuisine retains Le Chene by name without requiring a French Google type',()=>{expect(placeMatchesCuisine({name:'Le Chene',types:['restaurant']},'french')).toBe(true);});
test('French cuisine excludes an explicitly Mexican restaurant despite a French-looking article',()=>{expect(placeMatchesCuisine({name:'La Loteria',types:['mexican_restaurant','restaurant'],typeLabel:'Mexican restaurant'},'french')).toBe(false);});
test('coffee does not accept an unrelated generic restaurant',()=>{expect(placeMatchesFoodDrink({name:'Burger Grill',types:['restaurant']},'coffee')).toBe(false);expect(placeMatchesFoodDrink({name:'Espresso Corner',types:['cafe']},'coffee')).toBe(true);});

test('French name articles must be at the start, not a substring in an unrelated name',()=>{expect(placeMatchesCuisine({name:'The Chancla',types:['restaurant']},'french')).toBe(false);});
