import type { Note } from "@shared/learn";
import { id, nowIso } from "./util";
import { idbAll, idbDelete, idbSet } from "./idb";

export async function listNotes(hubId?: string): Promise<Note[]> {
  const notes = await idbAll<Note>("notes");
  const filtered = hubId ? notes.filter((note) => note.hubId === hubId) : notes;
  return filtered.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function addNote(input: {
  hubId: string;
  text: string;
  source?: Note["source"];
  moduleId?: string;
}): Promise<Note> {
  const text = input.text.replace(/\s+\n/g, "\n").trim();
  if (!input.hubId) throw new Error("请先选择一个学习枢纽。");
  if (text.length < 2) throw new Error("请先选中或填写要保存的句子。");
  const note: Note = {
    id: id("note"),
    hubId: input.hubId,
    text: text.slice(0, 4000),
    createdAt: nowIso(),
    updatedAt: nowIso(),
    source: input.source ?? "manual",
    moduleId: input.moduleId,
  };
  await idbSet("notes", note);
  return note;
}

export async function updateNote(note: Note, text: string): Promise<Note> {
  const next = { ...note, text: text.trim().slice(0, 4000), updatedAt: nowIso() };
  if (!next.text) throw new Error("笔记内容不能为空。");
  await idbSet("notes", next);
  return next;
}

export async function deleteNote(idValue: string): Promise<void> {
  await idbDelete("notes", idValue);
}
