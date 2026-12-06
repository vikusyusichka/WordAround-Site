/* Saving the set editor without undoing someone else's edit.

   The editor used to write every field it shows. A second tab opened before a
   rename still held the old title, so saving a new description there quietly
   put the old title back (QA). Now only what was changed in this editor is
   written, and a field that was also changed elsewhere since the editor
   opened — another tab, another device — is a conflict the person decides.

   `baseValues` and `base` are the form and the set as the editor opened them;
   they never follow later refetches, or the comparison would lose its anchor. */
import type { SetInfoValues } from '@/lib/createSetValidation';
import { DEFAULT_SET_ICON, resolveIcon } from '@/lib/iconSuggester';
import type { FlashcardSet, SetIconType } from '@/lib/models';
import { SET_COLOR_HEX } from '@/lib/setColors';
import type { SetInfoUpdate } from '@/lib/setService';
import { privacyLabelFor } from '@/lib/sharing';

export type SetInfoPatch = Partial<SetInfoUpdate>;
export type SetInfoField = keyof SetInfoUpdate;

const sameIcon = (a: SetIconType, b: SetIconType) => a.type === b.type && a.value === b.value;

/** Only the fields this editor changed, in the form they are stored. */
export const buildSetInfoPatch = ({
  base,
  baseValues,
  values,
}: {
  base: FlashcardSet;
  baseValues: SetInfoValues;
  values: SetInfoValues;
}): SetInfoPatch => {
  const patch: SetInfoPatch = {};
  const titleChanged = values.title !== baseValues.title;

  if (titleChanged) patch.title = values.title.trim();
  if (values.description !== baseValues.description) patch.description = values.description.trim();
  /* iOS's own label, only rewritten when the visibility itself changed — an
     old "Public" set that was never shared is not relabelled by a rename. */
  if (values.visibility !== baseValues.visibility) patch.privacy = privacyLabelFor(values.visibility);
  if (values.folderID !== baseValues.folderID) {
    patch.folderID = values.folderID;
    patch.folderName = values.folderName;
  }
  if (values.colorId !== baseValues.colorId) patch.colorHex = SET_COLOR_HEX[values.colorId];

  /* The default icon means "suggest one from the title", so a new title can
     change the icon even when the picker was not touched. */
  if (values.iconName !== baseValues.iconName || (titleChanged && values.iconName === DEFAULT_SET_ICON)) {
    const icon: SetIconType = { type: 'systemName', value: resolveIcon(values.iconName, values.title) };
    if (!sameIcon(icon, base.icon)) patch.icon = icon;
  }
  return patch;
};

/** Fields this editor changed that were also changed on the server since it
    opened, to something other than what this editor wants. */
export const conflictingFields = (
  base: FlashcardSet,
  server: FlashcardSet,
  patch: SetInfoPatch,
): SetInfoField[] => {
  const out: SetInfoField[] = [];
  const check = (field: SetInfoField, changedElsewhere: boolean, alreadyTheSame: boolean) => {
    if (changedElsewhere && !alreadyTheSame) out.push(field);
  };

  if (patch.title !== undefined) check('title', server.title !== base.title, server.title === patch.title);
  if (patch.description !== undefined) {
    check('description', server.description !== base.description, server.description === patch.description);
  }
  if (patch.privacy !== undefined) check('privacy', server.privacy !== base.privacy, server.privacy === patch.privacy);
  if (patch.folderID !== undefined) {
    const serverFolder = server.folderID ?? null;
    check('folderID', serverFolder !== (base.folderID ?? null), serverFolder === patch.folderID);
  }
  if (patch.colorHex !== undefined) {
    check('colorHex', server.colorHex !== base.colorHex, server.colorHex === patch.colorHex);
  }
  if (patch.icon !== undefined) check('icon', !sameIcon(server.icon, base.icon), sameIcon(server.icon, patch.icon));
  return out;
};

/** Thrown when saving would replace an edit made elsewhere; saved again with
    `force` once the person has said their version should win. */
export class SetEditConflictError extends Error {
  readonly fields: SetInfoField[];
  constructor(fields: SetInfoField[]) {
    super('sets.conflict');
    this.fields = fields;
  }
}
