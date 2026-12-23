import { Button } from "react-native-paper";
import { useFormContext } from "./form-context";

interface SubmitButtonProps {
  label: string;
  disabled?: boolean;
}

/** Submits the surrounding `form.AppForm`; busy and disabled while it does. */
export function SubmitButton({ label, disabled }: SubmitButtonProps) {
  const form = useFormContext();
  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <Button
          mode="contained"
          onPress={() => void form.handleSubmit()}
          loading={isSubmitting}
          disabled={disabled || isSubmitting}
        >
          {label}
        </Button>
      )}
    </form.Subscribe>
  );
}
