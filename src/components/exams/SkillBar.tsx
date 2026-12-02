/* A thin progress bar in the surrounding skill colour (--skill-accent, set by
   skillThemeVars on a parent), or in `color` when given. */
interface SkillBarProps {
  /** 0..1 */
  value: number;
  color?: string;
  label?: string;
}

export const SkillBar = ({ value, color, label }: SkillBarProps) => {
  const pct = Math.round(Math.max(0, Math.min(value, 1)) * 100);
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label}
      className="h-2 w-full overflow-hidden rounded-full bg-(--color-goal-progress-bg)"
    >
      <div
        className="h-full rounded-full bg-(--skill-accent) transition-[width] duration-500"
        style={{ width: `${pct}%`, ...(color ? { background: color } : {}) }}
      />
    </div>
  );
};
