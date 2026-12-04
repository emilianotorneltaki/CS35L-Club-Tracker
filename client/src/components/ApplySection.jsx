import { applyState } from '../lib/clubPageState.js';
import '../styles/components/apply.css';

// MH5 (+ MH9's disabled state): the Apply area students see on a club page.
export default function ApplySection({ club }) {
    const state = applyState(club);

    return (
        <section className="club-apply">
            <h2>Applications</h2>
            {state.kind === 'open' && (
                <a
                    className="btn btn--primary btn--lg"
                    href={state.url}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Apply
                </a>
            )}
            {state.kind === 'closed' && (
                <>
                    <button type="button" className="btn btn--primary btn--lg" disabled>
                        Apply
                    </button>
                    {state.reason && <p className="status">{state.reason}</p>}
                </>
            )}
            {state.kind === 'none' && (
                <p className="status">Applications are not open yet</p>
            )}
        </section>
    );
}