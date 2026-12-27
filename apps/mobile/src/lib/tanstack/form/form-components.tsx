import { Button, type ButtonProps } from "react-native-paper";
import { useFormContext } from "./form-context";

interface SubmitButtonProps extends Pick<ButtonProps, "style" | "contentStyle" | "labelStyle"> {
  label: string;
  disabled?: boolean;
}

/** Submits the surrounding `form.AppForm`; busy and disabled while it does. */
export function SubmitButton({ label, disabled, ...styles }: SubmitButtonProps) {
  const form = useFormContext();
  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <Button
          {...styles}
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
