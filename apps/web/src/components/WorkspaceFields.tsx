import { useId } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

export type FieldErrors = Record<string, string[] | undefined>;

export function WorkspaceFields({
  name,
  slug,
  errors,
  disabled,
  onNameChange,
  onSlugChange,
}: {
  name: string;
  slug: string;
  errors: FieldErrors;
  disabled?: boolean;
  onNameChange: (value: string) => void;
  onSlugChange: (value: string) => void;
}) {
  const id = useId();
  const nameError = errors.name?.[0];
  const slugError = errors.slug?.[0];

  return (
    <>
      <Field data-invalid={nameError ? true : undefined}>
        <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
        <Input
          id={`${id}-name`}
          name="name"
          autoComplete="off"
          disabled={disabled}
          value={name}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? `${id}-name-error` : undefined}
          onChange={(e) => onNameChange(e.currentTarget.value)}
          placeholder="Acme Studio"
        />
        {nameError && <FieldError id={`${id}-name-error`}>{nameError}</FieldError>}
      </Field>
      <Field data-invalid={slugError ? true : undefined}>
        <FieldLabel htmlFor={`${id}-slug`}>URL</FieldLabel>
        <Input
          id={`${id}-slug`}
          name="slug"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          value={slug}
          aria-invalid={slugError ? true : undefined}
          aria-describedby={slugError ? `${id}-slug-error` : `${id}-slug-hint`}
          onChange={(e) => onSlugChange(e.currentTarget.value)}
          placeholder="acme-studio"
        />
        <FieldDescription id={`${id}-slug-hint`}>
          {window.location.host}/w/{slug || 'your-workspace'}
        </FieldDescription>
        {slugError && <FieldError id={`${id}-slug-error`}>{slugError}</FieldError>}
      </Field>
    </>
  );
}
