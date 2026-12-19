import { Card, Stack, NumberInput } from "@mantine/core";
import { useScreeningFormContext } from "../../formContext/screening";

export function OperatingMarginStreakForm() {
  const form = useScreeningFormContext();

  return (
    <Card withBorder shadow="sm" padding="lg">
      <Stack>
        営業利益率の連続上昇
        <NumberInput
          label="連続上昇期数"
          min={1}
          allowDecimal={false}
          {...form.getInputProps("operating_margin_streak.params.count")}
        />
        <NumberInput
          label="加算点数"
          allowDecimal={false}
          {...form.getInputProps("operating_margin_streak.points")}
        />
      </Stack>
    </Card>
  );
}
