import React, { useEffect, useMemo, useRef, useState } from 'react';
import copy from 'copy-to-clipboard';
import { AlertCircle, Check, ChevronDown, Copy, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { stripAdvancedMetatags } from '../../shared/suno-v6';
import {
  ARTISTS, LANGUAGES, DEFAULT_ADVANCED, Advanced, Engine, SongResult,
  generateSong, lyricsToText, loadHistory, saveHistory,
} from './engine';
import './v6.css';

const ENGINE_INFO: Record<Engine, { label: string; hint: string }> = {
  gemini: { label: 'Gemini', hint: 'Polyvalent, tous styles' },
  grok: { label: 'Grok', hint: 'Sans filtre, pour le rap cru' },
};

export default function AppV6() {
  const [artist, setArtist] = useState('');
  const [query, setQuery] = useState('');
  const [theme, setTheme] = useState('');
  const [language, setLanguage] = useState('AUCUNE');
  const [engine, setEngine] = useState<Engine>(() => (localStorage.getItem('suno.v6.engine') as Engine) || 'gemini');
  const [advanced, setAdvanced] = useState<Advanced>(DEFAULT_ADVANCED);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SongResult | null>(null);
  const [variant, setVariant] = useState(0);
  const [history, setHistory] = useState<SongResult[]>(() => loadHistory());
  const [keepTags, setKeepTags] = useState(() => localStorage.getItem('suno.keepAdvancedTags') === '1');
  const [active, setActive] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const resultRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!busy) return;
    setElapsed(0);
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [busy]);

  useEffect(() => { localStorage.setItem('suno.v6.engine', engine); }, [engine]);
  useEffect(() => { localStorage.setItem('suno.keepAdvancedTags', keepTags ? '1' : '0'); }, [keepTags]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || (artist && q === artist.toLowerCase())) return [];
    return ARTISTS.filter(a => a.name.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q)).slice(0, 8);
  }, [query, artist]);

  const selected = ARTISTS.find(a => a.name === artist);
  function pick(a: typeof ARTISTS[number]) { setArtist(a.name); setQuery(titleCase(a.name)); setActive(0); }
  const canGenerate = !!artist && !busy;

  async function onGenerate(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canGenerate) return;
    setBusy(true); setError(null);
    if (window.matchMedia('(max-width: 959px)').matches) {
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
    try {
      const song = await generateSong({ artist, theme, language, engine, advanced });
      setResult(song); setVariant(0);
      const next = [song, ...history].slice(0, 10);
      setHistory(next); saveHistory(next);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (err: any) {
      setError(err?.message || 'La génération a échoué. Vérifie ta connexion puis relance.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`v6 engine-${engine}`}>
      <header className="v6-bar">
        <div className="v6-bar-in">
          <p className="v6-brand"><Mark />Suno Prompt Studio</p>
          <a className="v6-legacy" href="?legacy=1">Ancienne interface</a>
        </div>
      </header>

      <main className="v6-grid">
        <form className="v6-form" onSubmit={onGenerate} aria-busy={busy}>
          <h1 className="v6-form-title">Nouvelle chanson</h1>

          <div className="v6-field">
            <label className="v6-label" htmlFor="v6-artist">Artiste</label>
            <div className="v6-combo">
              <Search className="v6-combo-icon" size={18} aria-hidden />
              <input
                id="v6-artist"
                value={query}
                onChange={e => { setQuery(e.target.value); setActive(0); if (artist && e.target.value !== titleCase(artist)) setArtist(''); }}
                onKeyDown={e => {
                  if (!matches.length) return;
                  if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => (i + 1) % matches.length); }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => (i - 1 + matches.length) % matches.length); }
                  else if (e.key === 'Enter') { e.preventDefault(); pick(matches[active]); }
                  else if (e.key === 'Escape') { setQuery(artist ? titleCase(artist) : ''); }
                }}
                placeholder={`Chercher parmi ${ARTISTS.length} artistes`}
                autoComplete="off"
                role="combobox"
                aria-autocomplete="list"
                aria-controls="v6-artist-list"
                aria-expanded={matches.length > 0}
                aria-activedescendant={matches.length ? `v6-opt-${matches[active]?.id}` : undefined}
              />
              {matches.length > 0 && (
                <ul className="v6-options" role="listbox" id="v6-artist-list">
                  {matches.map((a, i) => (
                    <li key={a.id} id={`v6-opt-${a.id}`} role="option" aria-selected={i === active}
                      className={i === active ? 'on' : ''}
                      onMouseEnter={() => setActive(i)}
                      onMouseDown={e => { e.preventDefault(); pick(a); }}>
                      <strong>{titleCase(a.name)}</strong><span>{a.sub}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {selected && <span className="v6-help v6-picked">{selected.sub}</span>}
            {!selected && query.trim() && matches.length === 0 && (
              <span className="v6-help">Aucun profil pour « {query.trim()} ». Choisis un artiste de la liste.</span>
            )}
          </div>

          <label className="v6-field">
            <span className="v6-label">Thème</span>
            <textarea
              value={theme}
              onChange={e => setTheme(e.target.value)}
              rows={3}
              placeholder="Ex. un homme qui aime sans savoir le dire"
            />
          </label>

          <label className="v6-field">
            <span className="v6-label">Langue</span>
            <select value={language} onChange={e => setLanguage(e.target.value)}>
              {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </label>

          <fieldset className="v6-field">
            <legend className="v6-label">Moteur</legend>
            <div className="v6-seg">
              {(Object.keys(ENGINE_INFO) as Engine[]).map(k => (
                <label key={k} className={`eng-${k}${engine === k ? ' on' : ''}`}>
                  <input type="radio" name="engine" value={k} checked={engine === k} onChange={() => setEngine(k)} />
                  <strong>{ENGINE_INFO[k].label}</strong>
                  <span>{ENGINE_INFO[k].hint}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <details className="v6-advanced">
            <summary><SlidersHorizontal size={16} aria-hidden />Réglages avancés<ChevronDown className="v6-chev" size={16} aria-hidden /></summary>
            <div className="v6-advanced-body">
              <Slider label="Énergie" value={advanced.energy} onChange={v => setAdvanced({ ...advanced, energy: v })} />
              {engine === 'gemini' && (
                <Slider label="Intensité émotionnelle" value={advanced.intensity} onChange={v => setAdvanced({ ...advanced, intensity: v })} />
              )}
              <label className="v6-field">
                <span className="v6-label">Mélanger avec un 2ᵉ artiste (variantes V2 et V3)</span>
                <select value={advanced.secondArtist} onChange={e => setAdvanced({ ...advanced, secondArtist: e.target.value })}>
                  <option value="">Aucun</option>
                  {ARTISTS.filter(a => a.name !== artist).map(a => <option key={a.id} value={a.name}>{titleCase(a.name)}</option>)}
                </select>
              </label>
              <label className="v6-field">
                <span className="v6-label">À exclure en plus</span>
                <input value={advanced.extraExclude} onChange={e => setAdvanced({ ...advanced, extraExclude: e.target.value })} placeholder="Ex. autotune, choir" />
              </label>
              <label className="v6-check">
                <input type="checkbox" checked={advanced.coldOpen} onChange={e => setAdvanced({ ...advanced, coldOpen: e.target.checked })} />
                Démarrage direct (voix dès la 1ʳᵉ mesure, pas d'intro longue)
              </label>
            </div>
          </details>

          <div className="v6-go-wrap">
            <button className="v6-go" type="submit" disabled={!canGenerate}>
              {busy ? <><Equalizer />Génération en cours</> : <><Sparkles size={20} aria-hidden />Générer la chanson</>}
            </button>
            {!artist && !busy && <p className="v6-help">Choisis d'abord un artiste.</p>}
            {error && <p className="v6-error" role="alert"><AlertCircle size={18} aria-hidden />{error}</p>}
          </div>
        </form>

        <section className="v6-out" ref={resultRef} aria-live="polite">
          {busy && <Pending engine={engine} elapsed={elapsed} artist={selected ? titleCase(selected.name) : ''} />}
          {result ? (
            <Result song={result} variant={variant} setVariant={setVariant} keepTags={keepTags} setKeepTags={setKeepTags} />
          ) : !busy && (
            <div className="v6-empty">
              <p className="v6-empty-title">Choisis un artiste, écris ton thème, puis génère.</p>
              <p>Tu obtiendras le style, les exclusions et les paroles, prêts à coller dans Suno v6.</p>
              <Ghost />
            </div>
          )}

          {history.length > 0 && (
            <div className="v6-history">
              <h2>Dernières chansons</h2>
              <ul>
                {history.map(h => (
                  <li key={h.id}>
                    <button type="button" className={result?.id === h.id ? 'on' : ''} aria-current={result?.id === h.id || undefined}
                      onClick={() => { setResult(h); setVariant(0); }}>
                      <span className={`v6-dot eng-${h.engine}`} title={ENGINE_INFO[h.engine].label} aria-hidden />
                      <span className="v6-history-text">
                        <strong>{h.title}</strong>
                        <span>{titleCase(h.artist)}, {ENGINE_INFO[h.engine].label}, {new Date(h.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function Result({ song, variant, setVariant, keepTags, setKeepTags }: {
  song: SongResult; variant: number; setVariant: (i: number) => void; keepTags: boolean; setKeepTags: (v: boolean) => void;
}) {
  const style = song.styles[Math.min(variant, song.styles.length - 1)];
  const lyrics = lyricsToText(song.sections);
  const lyricsOut = keepTags ? lyrics : stripAdvancedMetatags(lyrics);
  const s = song.settings;

  return (
    <article className="v6-song">
      <header className="v6-song-head">
        <h2>{song.title}</h2>
        <p>{titleCase(song.artist)}{song.theme ? `, sur « ${song.theme} »` : ''}</p>
      </header>

      <div className="v6-block">
        <div className="v6-block-head">
          <h3>Style</h3>
          {song.styles.length > 1 && (
            <div className="v6-tabs" role="tablist" aria-label="Variantes de style">
              {song.styles.map((_, i) => (
                <button key={i} type="button" role="tab" aria-selected={variant === i} className={variant === i ? 'on' : ''} onClick={() => setVariant(i)}>V{i + 1}</button>
              ))}
            </div>
          )}
          <CopyButton text={style} label="Copier le style" />
        </div>
        <p className="v6-mono">{style}</p>
        {song.styles.length > 1 && <p className="v6-note">V1 = l'artiste pur. V2 et V3 = tempo et textures décalés, avec le 2ᵉ artiste s'il est choisi.</p>}
      </div>

      {song.exclude && (
        <div className="v6-block">
          <div className="v6-block-head">
            <h3>Exclude</h3>
            <CopyButton text={song.exclude} label="Copier les exclusions" />
          </div>
          <p className="v6-mono">{song.exclude}</p>
        </div>
      )}

      <dl className="v6-settings">
        <Gauge label="Weirdness" value={s.weirdness} />
        <Gauge label="Style Influence" value={s.styleInfluence} />
        <Gauge label="Variety" value={s.variety} />
        {s.bpm && <div className="v6-stat"><dt>BPM</dt><dd>{s.bpm}</dd></div>}
        {s.key && <div className="v6-stat"><dt>Tonalité</dt><dd>{s.key}</dd></div>}
      </dl>

      <div className="v6-block v6-lyrics">
        <div className="v6-block-head">
          <h3>Lyrics</h3>
          <label className="v6-check">
            <input type="checkbox" checked={keepTags} onChange={e => setKeepTags(e.target.checked)} />
            Garder les métatags v5.5
          </label>
          <CopyButton text={lyricsOut} label="Copier les paroles" />
        </div>
        <div className="v6-sheet">
          {song.sections.map(sec => {
            const text = keepTags ? sec.text : stripAdvancedMetatags(sec.text);
            return (
              <section key={sec.id}>
                <h4>{sec.type}</h4>
                <p>{text}</p>
              </section>
            );
          })}
        </div>
      </div>
      <p className="v6-note">Généré avec {ENGINE_INFO[song.engine].label}{song.model ? ` (${song.model})` : ''}. Dans Suno : colle le style, les exclusions dans Advanced Options, règle Variety à 0, puis colle les paroles.</p>
    </article>
  );
}

/** Réglage Suno 0-100 : valeur + jauge. */
function Gauge({ label, value }: { label: string; value: number | null }) {
  const v = typeof value === 'number' ? Math.max(0, Math.min(100, value)) : null;
  return (
    <div className="v6-stat">
      <dt>{label}</dt>
      <dd>{v ?? '—'}</dd>
      <span className="v6-gauge" aria-hidden><i style={{ width: `${v ?? 0}%` }} /></span>
    </div>
  );
}

function Pending({ engine, elapsed, artist }: { engine: Engine; elapsed: number; artist: string }) {
  return (
    <div className="v6-pending" role="status">
      <div className="v6-pending-head">
        <Equalizer big />
        <div>
          <p className="v6-pending-title">{ENGINE_INFO[engine].label} écrit{artist ? ` dans le style de ${artist}` : ''}</p>
          <p className="v6-help">Compte 30 à 90 secondes. Le moteur écrit, vérifie puis corrige. <span className="v6-elapsed">{elapsed} s</span></p>
        </div>
      </div>
      <Ghost shimmer />
    </div>
  );
}

/** Aperçu des trois champs Suno à remplir. */
function Ghost({ shimmer = false }: { shimmer?: boolean }) {
  return (
    <div className={`v6-ghost${shimmer ? ' shimmer' : ''}`} aria-hidden>
      <div><span>Style</span><i /><i style={{ width: '82%' }} /></div>
      <div><span>Exclude</span><i style={{ width: '46%' }} /></div>
      <div className="paper"><span>Lyrics</span><i style={{ width: '58%' }} /><i style={{ width: '64%' }} /><i style={{ width: '52%' }} /></div>
    </div>
  );
}

function Equalizer({ big = false }: { big?: boolean }) {
  return <span className={`v6-eq${big ? ' big' : ''}`} aria-hidden><i /><i /><i /><i /><i /></span>;
}

function Mark() {
  return (
    <svg className="v6-mark" viewBox="0 0 24 24" width="24" height="24" aria-hidden>
      <rect x="2" y="9" width="3" height="6" rx="1.5" />
      <rect x="7" y="5" width="3" height="14" rx="1.5" />
      <rect x="12" y="2" width="3" height="20" rx="1.5" />
      <rect x="17" y="7" width="3" height="10" rx="1.5" />
    </svg>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={`v6-copy${done ? ' done' : ''}`} onClick={() => { copy(text); setDone(true); setTimeout(() => setDone(false), 1600); }}>
      {done ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      <span>{done ? 'Copié' : label}</span>
    </button>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="v6-field">
      <span className="v6-label v6-slider-label">{label}<output>{value}</output></span>
      <input type="range" min={0} max={100} step={5} value={value} onChange={e => onChange(Number(e.target.value))}
        style={{ ['--fill' as any]: `${value}%` }} />
    </label>
  );
}

function titleCase(name: string) {
  return name.toLowerCase().replace(/(^|[\s.-])(\p{L})/gu, (_m, p, c) => p + c.toUpperCase());
}
