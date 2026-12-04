// NH1: a row of toggleable category chips
// Students use it to filter through clubs in seach page
// Clubs use it in recruitement settings

export default function CategoryChips({ categories, selected, onToggle, max }) {
    const full = max !== undefined && selected.length >= max;
    return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {categories.map((category) => {
                const on = selected.includes(category.id);
                return (
                    <button
                        key={category.id}
                        className="chip"
                        type="button"
                        aria-pressed={on}
                        disabled={!on && full}
                        onClick={() => onToggle(category.id)}
                    >
                    {on ? '✓ ' : ''}{category.name}
                    </button>
                );
            })}
        </div>
    );
}