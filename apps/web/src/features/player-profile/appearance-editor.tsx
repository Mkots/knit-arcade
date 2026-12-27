import {
  type Appearance,
  appearanceSchema,
  type ItemType,
  itemTypeSchema,
  type OwnProfile,
} from "@knit-arcade/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useHydrated } from "@tanstack/react-router";
import { type ReactElement, useState } from "react";

import { editorTexts, saveRefusalTexts } from "../../texts/player-profile.ts";
import { itemGroupTexts } from "../../texts/shop.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { useNotices } from "../app-shell/notices.tsx";
import { LoadedSection } from "../app-shell/section.tsx";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { ownProfileQuery } from "./get-profile.ts";
import { GuestProfile } from "./guest-profile.tsx";
import { ItemPicture } from "./item-picture.tsx";
import { PlayerBadge } from "./player-badge.tsx";
import { Look } from "./portrait.tsx";

const FIELDS = { avatar: "avatarId", frame: "frameId", background: "backgroundId" } as const;

type Item = OwnProfile["items"][number];

interface AppearanceEditorProps {
  /** What the server read for the first view of the page. */
  readonly initial: OwnProfile | undefined;
}

/** The own profile of a player. */
export function AppearanceEditor({ initial }: AppearanceEditorProps): ReactElement {
  const texts = useTexts(editorTexts);
  const query = useQuery({
    ...ownProfileQuery(useLanguage()),
    ...(initial !== undefined && { initialData: initial, refetchOnMount: false }),
  });
  if (readCode(query.error) === "sign_in_required" && query.data === undefined) {
    return <GuestProfile />;
  }
  return (
    <LoadedSection title={texts.choose} query={query} lines={24}>
      {(profile) => <Editor profile={profile} />}
    </LoadedSection>
  );
}

/** Only the selection belongs to this component. What is stored comes from the platform. */
// [impl:player-profile/fr-013#1]
function Editor({ profile }: { readonly profile: OwnProfile }): ReactElement {
  const texts = useTexts(editorTexts);
  const { nickname, appearance: stored, items } = profile;
  const [changes, setChanges] = useState<Partial<Appearance>>({});
  const selected = { ...stored, ...changes };
  const { mutate, isPending, error } = useSave(() => setChanges({}));
  const isChanged = Object.values(FIELDS).some((field) => selected[field] !== stored[field]);
  const find = (id: string) => items.find((item) => item.id === id) ?? null;
  const look = {
    avatar: find(selected.avatarId),
    frame: find(selected.frameId),
    background: find(selected.backgroundId),
  };
  const canSave = isChanged && !isPending;
  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) mutate(selected);
      }}
    >
      <section aria-label={texts.preview} className="flex flex-col gap-3">
        <Look appearance={look}>
          <p className="text-2xl font-bold">{nickname}</p>
          <p className="text-bark">{texts.previewHint}</p>
        </Look>
      </section>
      <noscript>
        <p>{texts.noScript}</p>
      </noscript>
      {itemTypeSchema.options.map((type) => (
        <Group
          key={type}
          type={type}
          items={items.filter((item) => item.type === type)}
          storedId={stored[FIELDS[type]]}
          selectedId={selected[FIELDS[type]]}
          onSelect={(id) => setChanges({ ...changes, [FIELDS[type]]: id })}
        />
      ))}
      <div className="flex flex-col items-start gap-3">
        <SaveMessage isPending={isPending} error={error} />
        <ActionButton type="submit" {...(!canSave && { "aria-disabled": true })}>
          {texts.save}
        </ActionButton>
      </div>
      <OtherPages nickname={nickname} avatar={find(stored.avatarId)} frame={find(stored.frameId)} />
    </form>
  );
}

function SaveMessage({
  isPending,
  error,
}: {
  readonly isPending: boolean;
  readonly error: Error | null;
}): ReactElement {
  const { saving } = useTexts(editorTexts);
  const refusals = useTexts(saveRefusalTexts);
  const code = readCode(error);
  const refusal = isRefusal(code) ? refusals[code] : refusals.unknown;
  return (
    <output className="font-bold">
      {isPending && saving}
      {!isPending && error !== null && refusal}
    </output>
  );
}

function OtherPages(player: {
  readonly nickname: string;
  readonly avatar: Item | null;
  readonly frame: Item | null;
}): ReactElement {
  const texts = useTexts(editorTexts);
  return (
    <div className="flex flex-col items-start gap-3">
      <p>{texts.publicPage}</p>
      <PlayerBadge {...player} />
      <Link to="/shop" className="inline-flex min-h-11 items-center underline">
        {texts.more}
      </Link>
    </div>
  );
}

interface GroupProps {
  readonly type: ItemType;
  readonly items: readonly Item[];
  readonly storedId: string;
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
}

/** All items of one type. The arrow keys move between them, as in every group of native radio buttons. */
function Group({ type, items, storedId, selectedId, onSelect }: GroupProps): ReactElement {
  const names = useTexts(itemGroupTexts);
  const { worn } = useTexts(editorTexts);
  // Before the application starts, a selection would have no effect.
  const isStarted = useHydrated();
  return (
    <fieldset disabled={!isStarted}>
      <legend className="mb-3 text-lg font-bold">{names[type]}</legend>
      <div className="xs:grid-cols-2 grid gap-4 md:grid-cols-3 lg:grid-cols-4">
        {items.map(({ id, name, picture }) => (
          <label
            key={id}
            className="rounded-patch bg-linen shadow-patch border-linen has-checked:border-berry has-focus-visible:outline-ink flex min-w-0 cursor-pointer flex-col gap-3 border-4 p-3 has-focus-visible:outline-3 has-focus-visible:outline-offset-2"
          >
            <ItemPicture
              picture={picture}
              className={`rounded-mark mx-auto w-full ${type === "background" ? "aspect-3/1" : "aspect-square max-w-40"}`}
              isDecoration
            />
            <span className="flex items-center gap-3 wrap-anywhere">
              <input
                type="radio"
                name={type}
                value={id}
                checked={id === selectedId}
                onChange={() => onSelect(id)}
                className="accent-berry size-6 shrink-0"
              />
              <span className="min-w-0 font-bold">{name}</span>
            </span>
            {id === storedId && (
              <span className="text-bark text-sm">
                <span aria-hidden="true">{"✓ "}</span>
                {worn}
              </span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function useSave(onSaved: () => void) {
  const { saved } = useTexts(editorTexts);
  const { queryKey } = ownProfileQuery(useLanguage());
  const client = useQueryClient();
  const notices = useNotices();
  return useMutation({
    mutationFn: (appearance: Appearance) =>
      askPlatform("/profile/appearance", {
        method: "PUT",
        body: appearance,
        schema: appearanceSchema,
      }),
    onSuccess: (appearance) => {
      client.setQueryData(queryKey, (profile) => profile && { ...profile, appearance });
      onSaved();
      notices.show(saved);
    },
  });
}

const readCode = (error: Error | null): string | undefined =>
  error instanceof PlatformError ? error.code : undefined;

const isRefusal = (code: string | undefined): code is keyof typeof saveRefusalTexts.en =>
  code !== undefined && Object.hasOwn(saveRefusalTexts.en, code);
