"use client";

import { Button, Gutter, useAuth, useListQuery } from "@payloadcms/ui";
import { type FormEvent, useEffect, useState } from "react";
import { z } from "zod";

import { readInput } from "../panel/form.ts";
import { Frame } from "../panel/frame.tsx";
import { post } from "../panel/post.ts";
import { linkSchema, PasswordLink } from "./password-link.tsx";

const rolesSchema = z.object({ docs: z.array(z.object({ id: z.string(), name: z.string() })) });
type Role = z.infer<typeof rolesSchema>["docs"][number];

/** Invites an administrator, and shows the link for the password once. */
export function InviteForm() {
  const { permissions } = useAuth();
  const { refineListData } = useListQuery();
  const roles = useRoles();
  const [link, setLink] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [isSending, setIsSending] = useState(false);

  const invite = async (form: HTMLFormElement) => {
    setIsSending(true);
    setProblem(undefined);
    setLink(undefined);
    const answer = await post("/api/administrators/invite", {
      name: readInput(form, "name"),
      email: readInput(form, "email"),
      roles: new FormData(form).getAll("roles"),
    });
    setIsSending(false);
    if (answer.status === "failed") {
      setProblem(answer.problem);
      return;
    }
    setLink(linkSchema.parse(answer.body).link);
    form.reset();
    await refineListData({});
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void invite(event.currentTarget);
  };

  if (permissions?.collections?.["administrators"]?.update === undefined) return null;
  return (
    <Gutter>
      <Frame>
        <form aria-label="Invite an administrator" onSubmit={submit}>
          <h2>Invite an administrator</h2>
          <div className="arcade__row">
            <label>
              Name <input name="name" required maxLength={80} autoComplete="off" />
            </label>
            <label>
              Email address <input name="email" type="email" required autoComplete="off" />
            </label>
          </div>
          <fieldset>
            <legend>Roles</legend>
            {roles.map(({ id, name }) => (
              <label key={id}>
                <input type="checkbox" name="roles" value={id} /> {name}
              </label>
            ))}
          </fieldset>
          <Button buttonStyle="secondary" type="submit" disabled={isSending}>
            Invite
          </Button>
          {problem !== undefined && <p role="alert">{problem}</p>}
          <output>{link !== undefined && <PasswordLink link={link} />}</output>
        </form>
      </Frame>
    </Gutter>
  );
}

function useRoles(): readonly Role[] {
  const [roles, setRoles] = useState<readonly Role[]>([]);
  useEffect(() => {
    const read = async () => {
      const response = await fetch("/api/roles?depth=0&limit=100&sort=name");
      if (response.ok) setRoles(rolesSchema.parse(await response.json()).docs);
    };
    // Without roles, the form still invites somebody who gets theirs later.
    read().catch(() => setRoles([]));
  }, []);
  return roles;
}
