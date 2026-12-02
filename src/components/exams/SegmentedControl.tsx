/* A two-or-more-way switch in the essay topic picker's style: a translucent
   tray with equal rounded buttons, the active one solid. */
interface SegmentedControlProps<T extends string> {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  className?: string;
}

export const SegmentedControl = <T extends string>({
  options,
  value,
  onChange,
  label,
  className = '',
}: SegmentedControlProps<T>) => (
  <div
    role="radiogroup"
    aria-label={label}
    className={`flex gap-1.5 rounded-[20px] bg-(--color-surface)/55 p-1.5 shadow-[0_6px_10px_rgba(0,0,0,0.03)] ${className}`}
  >
    {options.map((option) => {
      const active = option.id === value;
      return (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={active}
          onClick={() => onChange(option.id)}
          className={`min-w-[112px] flex-1 rounded-2xl px-5 py-2.5 text-[14px] font-bold transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-(--color-home-brand) focus-visible:ring-offset-2 focus-visible:outline-none ${
            active
              ? 'bg-(--color-primary-blue-solid) text-white'
              : 'bg-(--color-surface)/78 text-(--color-primary-blue) hover:bg-(--color-surface)'
          }`}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
