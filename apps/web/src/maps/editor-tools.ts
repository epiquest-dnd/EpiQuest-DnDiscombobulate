export const EDITOR_TOOLS = ['select', 'rect', 'polygon', 'pan'] as const;

export type EditorTool = (typeof EDITOR_TOOLS)[number];
