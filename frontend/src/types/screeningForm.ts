export type ScreeningFormValues = {
  operating_margin_streak: {
    points: number | string;
    params: {
      count: number | string;
    };
  };

  price_drawdown: {
    points: number | string;
    params: {
      lookback: string | null;
      threshold_pct: number | string;
    };
  };
};
