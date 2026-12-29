/**
 * The key of the device setting (see `useLocalSetting`) that says which map of
 * an adventure was open last. Written by the map screens, read by the list of
 * adventures to offer "Continue".
 */
export const lastMapKey = (adventureId: string) => `last-map:${adventureId}`
