import { Alert } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

// The tutorial videos and step-by-step guides live on the website, so they
// can be updated or added to without shipping a new app build.
const HOW_IT_WORKS_URL = 'https://www.ulamhub.com/how-it-works.html';

export type TutorialAnchor =
  | 'add-recipe'
  | 'explore-app'
  | 'cook'
  | 'meal-planner'
  | 'grocery-list'
  | 'what-can-i-make'
  | 'leftover-alchemist'
  | 'my-kitchen';

/** Opens a how-it-works section (or the whole page) in the in-app browser. */
export async function openTutorial(anchor?: TutorialAnchor): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(anchor ? `${HOW_IT_WORKS_URL}#${anchor}` : HOW_IT_WORKS_URL);
  } catch {
    // Falling back to the system browser covers devices with no in-app browser.
    Linking.openURL(anchor ? `${HOW_IT_WORKS_URL}#${anchor}` : HOW_IT_WORKS_URL).catch(() => {});
  }
}

export type RecipeSource = 'youtube' | 'tiktok' | 'instagram' | 'google';

/** Builds a recipe-search link for each source. These are ordinary https
 * links: on a phone that has the app installed the OS opens the app, and
 * otherwise they open the website, so no extra app permissions are needed.
 * Instagram has no keyword search by URL, only hashtag pages, so its query
 * is squashed into a single tag. */
export function recipeSearchUrl(source: RecipeSource, query: string): string {
  const q = query.trim();
  switch (source) {
    case 'youtube':
      return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${q || 'easy'} recipe`)}`;
    case 'tiktok':
      return `https://www.tiktok.com/search?q=${encodeURIComponent(`${q || 'easy'} recipe`)}`;
    case 'instagram': {
      const tag = q.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      return `https://www.instagram.com/explore/tags/${encodeURIComponent(tag ? `${tag}recipe` : 'recipes')}/`;
    }
    case 'google':
      return `https://www.google.com/search?q=${encodeURIComponent(`${q || 'easy'} recipe`)}`;
  }
}

export async function openRecipeSearch(source: RecipeSource, query: string, failTitle: string, failBody: string): Promise<void> {
  try {
    await Linking.openURL(recipeSearchUrl(source, query));
  } catch {
    Alert.alert(failTitle, failBody);
  }
}
