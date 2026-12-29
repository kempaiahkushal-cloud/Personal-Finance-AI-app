import { money2, catLabel } from '../lib.js';
import { IconBrain, IconInfo } from './Icons.jsx';
import './ExplanationPanel.css';

/**
 * Explainable-AI panel. Shows the plain-language SHAP explanation, then the
 * signed per-category contributions as a diverging bar chart centered at $0:
 *   right / gold  = pushes the forecast UP (spending rising)
 *   left  / teal  = pulls the forecast DOWN (spending easing)
 */
export default function ExplanationPanel({ forecast, loading }) {
  const items = (forecast?.featureImportances ?? []).filter((c) => Math.abs(c.shap) >= 0.5);
  const maxAbs = items.reduce((m, c) => Math.max(m, Math.abs(c.shap)), 1);

  return (
    <section className="card xai">
      <div className="xai__head">
        <span className="pill xai__pill"><IconBrain size={14} /> Why this forecast</span>
        <span className="xai__tag">SHAP · explainable</span>
      </div>

      <div className="xai__text">
        {loading ? 'Analyzing your spending patterns…'
          : (forecast?.explanation || 'No explanation available.')}
      </div>

      <div className="xai__chartlabel">
        <span className="eyebrow">Contribution to forecast</span>
        <span className="xai__axis">
          <em className="down">− eases</em>
          <em className="up">raises +</em>
        </span>
      </div>

      <div className="xai__bars">
        {items.map((c) => {
          const pct = (Math.abs(c.shap) / maxAbs) * 50; // half-width max
          const up = c.shap >= 0;
          return (
            <div key={c.feature} className="xai__row">
              <span className="xai__cat">{catLabel(c.category)}</span>
              <div className="xai__track">
                <span className="xai__mid" />
                <span
                  className={`xai__fill ${up ? 'up' : 'down'}`}
                  style={up
                    ? { left: '50%', width: `${pct}%` }
                    : { right: '50%', width: `${pct}%` }}
                />
              </div>
              <span className={`xai__val mono ${up ? 'up' : 'down'}`}>
                {up ? '+' : '−'}{money2(Math.abs(c.shap))}
              </span>
            </div>
          );
        })}
        {!loading && items.length === 0 && (
          <div className="xai__empty">Spending is stable — no category is moving the forecast.</div>
        )}
      </div>

      <div className="xai__foot">
        <IconInfo size={13} />
        Each value is the exact contribution of that category’s recent trend, computed with SHAP.
      </div>
    </section>
  );
}
