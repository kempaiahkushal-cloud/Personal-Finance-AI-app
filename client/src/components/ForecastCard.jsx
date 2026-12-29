import { money, money2, catLabel, catColor } from '../lib.js';
import { IconSpark, IconArrowRight } from './Icons.jsx';
import './ForecastCard.css';

export default function ForecastCard({ forecast, loading }) {
  const pred = forecast?.prediction ?? 0;
  const base = forecast?.baseValue ?? 0;
  const delta = pred - base;
  const breakdown = forecast?.breakdown ?? {};
  const rows = Object.entries(breakdown)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  const max = rows.length ? rows[0][1] : 1;

  return (
    <section className="card fc">
      <div className="fc__head">
        <span className="pill fc__pill"><IconSpark size={14} /> AI Forecast</span>
        <span className="fc__horizon">Next 30 days</span>
      </div>

      <div className="fc__value mono">{loading ? '—' : money(pred)}</div>

      <div className="fc__delta">
        <span className="fc__base mono">Baseline {money(base)}</span>
        <IconArrowRight size={14} />
        <span className={`fc__chip ${delta >= 0 ? 'up' : 'down'}`}>
          {delta >= 0 ? '+' : '−'}{money(Math.abs(delta))} vs usual
        </span>
      </div>

      <div className="fc__breakdown">
        <div className="eyebrow" style={{ marginBottom: 8 }}>Predicted by category</div>
        {rows.map(([cat, val]) => (
          <div key={cat} className="fc__row">
            <span className="fc__cat">{catLabel(cat)}</span>
            <div className="fc__bar">
              <span style={{ width: `${(val / max) * 100}%`, background: catColor(cat) }} />
            </div>
            <span className="fc__amt mono">{money2(val)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
