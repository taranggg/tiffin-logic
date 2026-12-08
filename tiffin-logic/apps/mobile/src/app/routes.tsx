import React from 'react';
import type { Route } from '../logic';
import {
  AiScreen,
  BuildingScreen,
  CookScreen,
  FavouritesScreen,
  GroceryScreen,
  HouseholdScreen,
  IntroScreen,
  PantryScreen,
  PlannerScreen,
  PlanScreen,
  PlusScreen,
  ProfileScreen,
  RecipeScreen,
  SetupScreen,
  SignInScreen,
  SwapScreen,
  WelcomeScreen,
  WrapScreen,
} from '../screens';

/**
 * The journey, in one place:
 *
 *   Welcome → Planner (5 steps) → Building → Week ⇄ Shop ⇄ Chat ⇄ Pantry ⇄ Me
 *                                             ↳ Recipe → Cook mode → back to Week
 *                                             ↳ Swap
 *
 * Navigation is a reducer (src/logic/journey.ts); this shell only draws the
 * current route, animates the move, and shows the tab bar where it belongs.
 */
export function renderRoute(route: Route) {
  switch (route.name) {
    case 'intro':
      return <IntroScreen />;
    case 'welcome':
      return <WelcomeScreen />;
    case 'planner':
      return <PlannerScreen initialStep={route.step} />;
    case 'building':
      return <BuildingScreen />;
    case 'week':
      return <PlanScreen />;
    case 'grocery':
      return <GroceryScreen />;
    case 'chat':
      return <AiScreen />;
    case 'pantry':
      return <PantryScreen />;
    case 'profile':
      return <ProfileScreen />;
    case 'recipe':
      return <RecipeScreen recipeId={route.recipeId} servings={route.servings} day={route.day} slot={route.slot} />;
    case 'cook':
      return <CookScreen recipeId={route.recipeId} servings={route.servings} day={route.day} slot={route.slot} />;
    case 'swap':
      return <SwapScreen day={route.day} slot={route.slot} />;
    case 'signin':
      return <SignInScreen reason={route.reason} />;
    case 'setup':
      return <SetupScreen edit={route.edit} initialStep={route.step} />;
    case 'household':
      return <HouseholdScreen />;
    case 'favourites':
      return <FavouritesScreen />;
    case 'wrap':
      return <WrapScreen />;
    case 'plus':
      return <PlusScreen feature={route.feature} />;
    default:
      return <WelcomeScreen />;
  }
}
