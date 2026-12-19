import { createFormContext } from "@mantine/form";
import type { ScreeningFormValues } from "../types/screeningForm";

export const [
  ScreeningFormProvider,
  useScreeningFormContext,
  useScreeningForm,
] = createFormContext<ScreeningFormValues>();
