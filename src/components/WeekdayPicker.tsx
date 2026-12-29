import { weekdayNames } from "../lib/date";

type Props = {
  label: string;
  days: string[];
  onChange: (days: string[]) => void;
};

export default function WeekdayPicker({ label, days, onChange }: Props) {
  return (
    <fieldset className="weekday-picker field-full">
      <legend>{label}</legend>
      <div>
        {[1, 2, 3, 4, 5, 6, 0].map((index) => {
          const key = String(index);
          const selected = days.includes(key);
          const name = weekdayNames[index];
          return (
            <button
              key={key}
              type="button"
              aria-label={name}
              aria-pressed={selected}
              onClick={() =>
                onChange(
                  selected ? days.filter((d) => d !== key) : [...days, key],
                )
              }
            >
              {name.slice(0, 3)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
