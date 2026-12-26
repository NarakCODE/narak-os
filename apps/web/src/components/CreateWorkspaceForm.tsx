import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createWorkspaceSchema,
  generateId,
  slugifyWorkspaceName,
  type SessionPayload,
} from '@personal-os/shared';
import { WorkspaceFields, type FieldErrors } from '@/components/WorkspaceFields';
import { Button } from '@/components/ui/button';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { ApiClientError, SESSION_QUERY_KEY, createWorkspace } from '@/lib/api-client';

export function CreateWorkspaceForm({ onCreated }: { onCreated?: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  // One ID per form, so submitting again after a dropped response cannot create a second workspace.
  const [id] = useState(generateId);
  const [name, setName] = useState('');
  const [customSlug, setCustomSlug] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const slug = customSlug ?? slugifyWorkspaceName(name);

  const mutation = useMutation({
    mutationFn: createWorkspace,
    onSuccess: async (workspace) => {
      qc.setQueryData<SessionPayload>(SESSION_QUERY_KEY, (prev) =>
        prev && {
          ...prev,
          workspaces: [...prev.workspaces.filter((w) => w.id !== workspace.id), workspace],
        },
      );
      void qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
      await navigate({ to: '/w/$workspaceSlug', params: { workspaceSlug: workspace.slug } });
      onCreated?.();
    },
    onError: (err) => {
      const fieldErrors = err instanceof ApiClientError ? err.fieldErrors : undefined;
      setErrors(fieldErrors ?? { form: [err.message] });
    },
  });

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = createWorkspaceSchema.safeParse({ id, name, slug });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        next[key] ??= [issue.message];
      }
      setErrors(next);
      return;
    }
    setErrors({});
    mutation.mutate({ id, name: parsed.data.name, slug: parsed.data.slug });
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <WorkspaceFields
          name={name}
          slug={slug}
          errors={errors}
          onNameChange={setName}
          onSlugChange={setCustomSlug}
        />
        {errors.form && <FieldError>{errors.form[0]}</FieldError>}
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Creating…' : 'Create workspace'}
        </Button>
      </FieldGroup>
    </form>
  );
}
