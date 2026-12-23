import { createFormHook } from "@tanstack/react-form";
import { EmailField, PasswordField, TextField } from "./field-components";
import { SubmitButton } from "./form-components";
import { fieldContext, formContext } from "./form-context";

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, EmailField, PasswordField },
  formComponents: { SubmitButton },
});
