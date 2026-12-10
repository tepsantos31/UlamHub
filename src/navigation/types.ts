import { ExtractedRecipe } from '../api/client';

export type RootStackParamList = {
  Splash: undefined;
  OnboardingCarousel: undefined;
  OnboardingAuth: undefined;
  OnboardingQuiz: undefined;
  Main: { screen?: keyof MainTabParamList } | undefined;
  RecipeDetail: { recipeId: string };
  // Either a saved recipe (by id), or an unsaved AI suggestion (`draft`) that
  // exists only in memory — after cooking it the user saves or discards it.
  CookMode: { recipeId?: string; draft?: ExtractedRecipe; draftMethod?: 'leftover' | 'whatcanimake' };
  AIRecipeResult: { extracted: ExtractedRecipe; method: 'leftover' | 'whatcanimake' };
  KitchenAI: { prefill?: string } | undefined;
  AddRecipe: { sharedUrl?: string } | undefined;
  AddRecipeReview: { method: 'manual' | 'url' | 'photo' | 'leftover' | 'whatcanimake'; extracted?: ExtractedRecipe; sourceUrl?: string };
  ShareIntent: undefined;
  Notifications: undefined;
  Paywall: undefined;
  LeftoverAlchemist: undefined;
  WhatCanIMake: undefined;
  IngredientScanner: undefined;
  PartyPlanner: { selectedRecipeIds?: string[] } | undefined;
  SelectPartyDishes: { limit: number; initialSelectedIds: string[] };
  EditDayPlan: { dayIndex: number };
  MyRecipes: undefined;
  Kitchen: undefined;
  KitchenJoin: { code?: string } | undefined;
  MemberKitchen: { memberId: string; kitchenName: string };
  SharedRecipe: { rowId: string };
  SupportChat: undefined;
  Tutorials: undefined;
  Legal: { doc: 'privacy' | 'terms' };
};

export type MainTabParamList = {
  Home: undefined;
  Browse: { filter?: string } | undefined;
  Planner: undefined;
  Grocery: undefined;
  Profile: undefined;
};
