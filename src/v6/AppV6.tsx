import React, { useEffect, useMemo, useRef, useState } from 'react';
import copy from 'copy-to-clipboard';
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
  const resultRef = useRef<HTMLElement>(null);

  useEffect(() => { localStorage.setItem('suno.v6.engine', engine); }, [engine]);
  useEffect(() => { localStorage.setItem('suno.keepAdvancedTags', keepTags ? '1' : '0'); }, [keepTags]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || (artist && q === artist.toLowerCase())) return [];
    return ARTISTS.filter(a => a.name.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q)).slice(0, 8);
  }, [query, artist]);

  const selected = ARTISTS.find(a => a.name === artist);
  const canGenerate = !!artist && !busy;

  async function onGenerate(e?: React.FormEvent) {
    e?.preventDefault();
    if (!canGenerate) return;
    setBusy(true); setError(null);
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
      <header className="v6-top">
        <h1 className="v6-brand">Suno Prompt Studio</h1>
        <a className="v6-legacy" href="?legacy=1">Ancienne interface</a>
      </header>

      <main className="v6-grid">
        <form className="v6-form" onSubmit={onGenerate} aria-busy={busy}>
          <label className="v6-field">
            <span className="v6-label">Artiste</span>
            <div className="v6-combo">
              <input
                value={query}
                onChange={e => { setQuery(e.target.value); if (artist && e.target.value !== titleCase(artist)) setArtist(''); }}
                placeholder={`Chercher parmi ${ARTISTS.length} artistes`}
                autoComplete="off"
                aria-autocomplete="list"
                aria-expanded={matches.length > 0}
              />
              {matches.length > 0 && (
                <ul className="v6-options" role="listbox">
                  {matches.map(a => (
                    <li key={a.id}>
                      <button type="button" role="option" aria-selected={false}
                        onClick={() => { setArtist(a.name); setQuery(titleCase(a.name)); }}>
                        <strong>{titleCase(a.name)}</strong><span>{a.sub}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {selected && <span className="v6-help">{selected.sub}</span>}
            {!selected && query.trim() && matches.length === 0 && (
              <span className="v6-help">Aucun profil pour « {query.trim()} ». Choisis un artiste de la liste.</span>
            )}
          </label>

          <label className="v6-field">
            <span className="v6-label">Thème</span>
            <textarea
              value={theme}
              onChange={e => setTheme(e.target.value)}
              rows={3}
              placeholder="Ex. un homme qui aime sans savoir le dire"
            />
          </label>

          <div className="v6-row">
            <label className="v6-field">
              <span className="v6-label">Langue</span>
              <select value={language} onChange={e => setLanguage(e.target.value)}>
                {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </label>

            <fieldset className="v6-field v6-engine">
              <legend className="v6-label">Moteur</legend>
              <div className="v6-seg">
                {(Object.keys(ENGINE_INFO) as Engine[]).map(k => (
                  <label key={k} className={engine === k ? 'on' : ''}>
                    <input type="radio" name="engine" value={k} checked={engine === k} onChange={() => setEngine(k)} />
                    {ENGINE_INFO[k].label}
                  </label>
                ))}
              </div>
              <span className="v6-help">{ENGINE_INFO[engine].hint}</span>
            </fieldset>
          </div>

          <details className="v6-advanced">
            <summary>Réglages avancés</summary>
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
          </details>

          <button className="v6-go" type="submit" disabled={!canGenerate}>
            {busy ? 'Génération en cours…' : 'Générer la chanson'}
          </button>
          {!artist && <p className="v6-help">Choisis d'abord un artiste.</p>}
          {busy && <p className="v6-help" role="status">Compte 30 à 90 secondes. Le moteur écrit, vérifie puis corrige.</p>}
          {error && <p className="v6-error" role="alert">{error}</p>}
        </form>

        <section className="v6-out" ref={resultRef} aria-live="polite">
          {result ? (
            <Result song={result} variant={variant} setVariant={setVariant} keepTags={keepTags} setKeepTags={setKeepTags} />
          ) : (
            <div className="v6-empty">
              <p>Choisis un artiste, écris ton thème, puis génère.</p>
              <p>Tu obtiendras le style, les exclusions et les paroles, prêts à coller dans Suno v6.</p>
            </div>
          )}

          {history.length > 0 && (
            <div className="v6-history">
              <h2>Dernières chansons</h2>
              <ul>
                {history.map(h => (
                  <li key={h.id}>
                    <button type="button" className={result?.id === h.id ? 'on' : ''} onClick={() => { setResult(h); setVariant(0); }}>
                      <strong>{h.title}</strong>
                      <span>{titleCase(h.artist)}, {ENGINE_INFO[h.engine].label}, {new Date(h.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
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
                <button key={i} role="tab" aria-selected={variant === i} className={variant === i ? 'on' : ''} onClick={() => setVariant(i)}>V{i + 1}</button>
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
        <div><dt>Weirdness</dt><dd>{s.weirdness ?? '—'}</dd></div>
        <div><dt>Style Influence</dt><dd>{s.styleInfluence ?? '—'}</dd></div>
        <div><dt>Variety</dt><dd>{s.variety}</dd></div>
        {s.bpm && <div><dt>BPM</dt><dd>{s.bpm}</dd></div>}
        {s.key && <div><dt>Tonalité</dt><dd>{s.key}</dd></div>}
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

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="v6-copy" onClick={() => { copy(text); setDone(true); setTimeout(() => setDone(false), 1600); }}>
      {done ? 'Copié' : label}
    </button>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="v6-field">
      <span className="v6-label v6-slider-label">{label}<output>{value}</output></span>
      <input type="range" min={0} max={100} step={5} value={value} onChange={e => onChange(Number(e.target.value))} />
    </label>
  );
}

function titleCase(name: string) {
  return name.toLowerCase().replace(/(^|[\s.-])(\p{L})/gu, (_m, p, c) => p + c.toUpperCase());
}
