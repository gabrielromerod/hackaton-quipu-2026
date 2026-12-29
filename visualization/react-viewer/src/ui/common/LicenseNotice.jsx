import { useEffect, useState } from "react";

export const REPO_URL = "https://github.com/gabrielromerod/hackaton-quipu-2026";
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`;
export const NOTICE_URL = `${REPO_URL}/blob/main/NOTICE`;
export const CITATION_URL = `${REPO_URL}/blob/main/CITATION.cff`;

export const APA_CITATION =
  "Aquino Espinoza, J., Romero Diez, G. E., Felix Aponte, R. J., & Frisancho Mayorga, C. M. R. (2026). " +
  "Patterns in the Knots: Explainable Huánuco Similarity and Procedural 3D Reconstruction for Archaeological Quipus " +
  "(Version 2.0.0) [Computer software]. Team Coinage, Global Quipu Hackathon 2026. " +
  "https://github.com/gabrielromerod/hackaton-quipu-2026";

export const BIBTEX_CITATION = `@software{coinage_quipu_2026,
  author       = {Aquino Espinoza, Juan and Romero Diez, Gabriel Eduardo and Felix Aponte, Renzo Josimar and Frisancho Mayorga, Christian Maxim Ricardo},
  title        = {{Patterns in the Knots: Explainable Hu\\'anuco Similarity and Procedural 3D Reconstruction for Archaeological Quipus}},
  year         = {2026},
  version      = {2.0.0},
  license      = {Apache-2.0},
  publisher    = {GitHub},
  url          = {https://github.com/gabrielromerod/hackaton-quipu-2026}
}`;

function useCopyState() {
  const [copied, setCopied] = useState(null);
  const copy = (kind, text) => {
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(kind);
        setTimeout(() => setCopied((cur) => (cur === kind ? null : cur)), 2000);
      },
      () => {},
    );
  };
  return { copied, copy };
}

function CitationActions({ copied, copy }) {
  return (
    <div className="lic-actions">
      <button type="button" className="btn" onClick={() => copy("apa", APA_CITATION)}>
        {copied === "apa" ? "APA copied" : "Copy APA"}
      </button>
      <button type="button" className="btn" onClick={() => copy("bib", BIBTEX_CITATION)}>
        {copied === "bib" ? "BibTeX copied" : "Copy BibTeX"}
      </button>
      <a className="btn" href={LICENSE_URL} target="_blank" rel="noreferrer">
        Apache-2.0
      </a>
      <a className="btn" href={NOTICE_URL} target="_blank" rel="noreferrer">
        NOTICE
      </a>
      <a className="btn" href={CITATION_URL} target="_blank" rel="noreferrer">
        CITATION.cff
      </a>
    </div>
  );
}

const AUTHORS = [
  "Juan Aquino Espinoza",
  "Gabriel Eduardo Romero Diez",
  "Renzo Josimar Felix Aponte",
  "Christian Maxim Ricardo Frisancho Mayorga",
];

function AuthorList() {
  return (
    <span className="lic-authors">
      {AUTHORS.map((name, i) => (
        <span key={name}>
          {i > 0 && (
            <span className="lic-sep" aria-hidden="true">
              {" "}
              ·{" "}
            </span>
          )}
          <span className="lic-author">{name}</span>
        </span>
      ))}
    </span>
  );
}

// Full editorial footer rendered at the bottom of the Huánuco page.
export function LicenseFooter() {
  const { copied, copy } = useCopyState();
  return (
    <footer className="lic-footer" aria-label="License and attribution">
      <div className="lic-footer-text">
        <strong>Apache License 2.0</strong> · Copyright © 2026 Team Coinage: <AuthorList />.
        <span>
          {" "}
          Any use, redistribution, or derivative work must retain attribution (<code>NOTICE</code> /{" "}
          <code>CITATION.cff</code>). Archaeological corpus: Open Quipu / Open Khipu Repository v2.1.0 (DOI{" "}
          <code>10.5281/zenodo.18025748</code>).
        </span>
      </div>
      <CitationActions copied={copied} copy={copy} />
    </footer>
  );
}

// Collapsible license & citation block inside the 3D viewer's Data drawer (always accessible on every screen size).
export function DrawerLicense() {
  const { copied, copy } = useCopyState();
  return (
    <details className="keys lic-drawer">
      <summary>License &amp; Citation · Apache-2.0</summary>
      <p className="foot">
        Code licensed under <strong>Apache License 2.0</strong> (© 2026 Team Coinage). Any reuse or derivative work must
        preserve attribution via <code>NOTICE</code> and cite <code>CITATION.cff</code>.
      </p>
      <CitationActions copied={copied} copy={copy} />
      <p className="foot">Corpus: Open Quipu / OKR v2.1.0 (DOI 10.5281/zenodo.18025748).</p>
    </details>
  );
}

// Compact badge on the 3D stage that opens a clean Apache-2.0 & Citation dialog.
export function StageLicenseBadge() {
  const [open, setOpen] = useState(false);
  const { copied, copy } = useCopyState();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="hud-license"
        onClick={() => setOpen(true)}
        title="Apache License 2.0 · Attribution & citation (Team Coinage)"
      >
        Apache-2.0 · © 2026 Team Coinage · Cite
      </button>
      {open && (
        <div className="lic-backdrop" role="presentation" onClick={() => setOpen(false)}>
          <div
            className="lic-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lic-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="lic-modal-head">
              <div>
                <span className="eyebrow">Apache License 2.0 · Mandatory Attribution (NOTICE)</span>
                <h2 id="lic-modal-title">License &amp; How to Cite</h2>
              </div>
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                Close
              </button>
            </header>
            <p className="lic-modal-note">
              All original code, analysis, and 3D viewer components are released under the{" "}
              <strong>Apache License, Version 2.0</strong> (Copyright © 2026 <strong>Team Coinage</strong>:{" "}
              <AuthorList />
              ). Under Section 4(d), redistributions and derivative works must retain the attribution in{" "}
              <code>NOTICE</code>.
            </p>
            <div className="lic-cite-block">
              <span className="hud-label">APA</span>
              <p>{APA_CITATION}</p>
            </div>
            <div className="lic-cite-block">
              <span className="hud-label">BibTeX</span>
              <pre>{BIBTEX_CITATION}</pre>
            </div>
            <CitationActions copied={copied} copy={copy} />
            <p className="foot">
              Underlying archaeological data retain the Open Quipu / Open Khipu Repository v2.1.0 license (DOI{" "}
              <code>10.5281/zenodo.18025748</code>).
            </p>
          </div>
        </div>
      )}
    </>
  );
}
