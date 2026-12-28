import { lastPlansOf } from '../lastPlans';
import { useStore } from './hooks';

/** Whether the build plans made last on this device still show the design. `quiet`: only said when they do not. */
export function LastPlansNote({ quiet }: { quiet?: boolean }) {
  const s = useStore();
  // what is only being tried is not the design yet
  const p = lastPlansOf(s.trialBase ?? s.doc);
  if (!p || (quiet && p.current)) return null;
  const when = new Date(p.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <p className={p.current ? 'fine' : 'note warn'} id={quiet ? 'plans-outdated' : 'last-plans'} data-current={p.current}>
      {p.current ? (
        <>The build plans made on {when} ({p.file}) show the design as it is now.</>
      ) : (
        <>
          <b>Your last build plans are out of date.</b> {p.file} was made on {when}, and the design has changed since. Make them again before anyone works from them.
        </>
      )}
    </p>
  );
}
