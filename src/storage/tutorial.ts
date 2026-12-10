import { getJSON, setJSON, KEYS } from './db';

// Local-only state for the first-run help on Home. Not synced: it is about
// this device's first-run experience, and a signed-in account on a second
// phone should see its own getting-started card.
export interface TutorialState {
  checklistDismissed: boolean;
  kitchenVisited: boolean;
}

const DEFAULT_STATE: TutorialState = { checklistDismissed: false, kitchenVisited: false };

export async function getTutorialState(): Promise<TutorialState> {
  const stored = await getJSON<Partial<TutorialState>>(KEYS.tutorial, {});
  return { ...DEFAULT_STATE, ...stored };
}

export async function updateTutorialState(patch: Partial<TutorialState>): Promise<TutorialState> {
  const next = { ...(await getTutorialState()), ...patch };
  await setJSON(KEYS.tutorial, next);
  return next;
}
