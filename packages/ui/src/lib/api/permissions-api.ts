export interface ConversationOperationsAccess {
  read(sessionId: string): Promise<{ available: false } | { available: true; enabled: boolean }>;
  setEnabled(sessionId: string, enabled: boolean): Promise<boolean>;
}

export interface SchedulerDictation {
  requiresHost?: boolean;
  readSelection(): { model?: string } | null;
  saveSelection(selection: { model?: string } | null): void;
  listModels(signal: AbortSignal): Promise<Array<{ id: string; name: string }>>;
}
