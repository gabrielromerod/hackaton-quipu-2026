import Icon from "../common/Icon.jsx";
import { LicenseFooter } from "../common/LicenseNotice.jsx";

const LAYERS = [
  {
    title: "Frontend Edge · AWS Amplify + CloudFront",
    spec: "React 19 · Vite 7 · Three.js · Apache-2.0",
    body: "Automated builds via amplify.yml run all 26 Node unit tests before publishing the static SPA to CloudFront CDN. All 15-variable weight recalculations, radar/histogram charts, and 3D interactions run directly in the user's browser.",
  },
  {
    title: "Serverless 3D & Ranking API · AWS Lambda",
    spec: "Container Image (linux/amd64) · 2 GB RAM · Python 3.12",
    body: "Packages visualization/serve_3d.py (stdlib-only procedural 3D glTF generator) behind AWS Lambda Web Adapter 0.9.0 and a Lambda Function URL with RESPONSE_STREAM for low-latency streaming of JSON and binary .glb models.",
  },
  {
    title: "Immutable Research Corpus (Read-Only)",
    spec: "588 OKR records · 500 evaluable · 5,086 catalog groups",
    body: "Embeds the pinned Open Quipu SQLite snapshot (rev. 00f56d77, read-only mode), huanuco-ranking.json (15 explainable variables + Top-50 cord/block tables), and group-patterns.json (1,864,008 group comparisons) with zero database mutations.",
  },
  {
    title: "Security & Observability · IAM + CloudWatch",
    spec: "QuipuLambdaRole · /aws/lambda/quipu-3d-api · /healthz",
    body: "Least-privilege IAM execution role, explicit CORS headers on the Function URL, health probe at /healthz, and structured request/error logging in Amazon CloudWatch Logs with zero exposed credentials or raw SQLite file endpoints.",
  },
];

// Dedicated Solution Architecture page (#/architecture) displaying the official AWS Serverless diagram,
// editable draw.io download, and concise technical breakdown of each layer.
export default function ArchitecturePage({ dark, onToggleTheme }) {
  return (
    <div className="hv arch-page">
      <header className="hv-top">
        <a className="btn" href="#/">
          <Icon name="back" />
          3D catalog
        </a>
        <h1>Architecture</h1>
        <div className="hv-top-right">
          <a className="btn" href="#/huanuco">
            Huánuco ranking
          </a>
          <a className="btn" href="/architecture/aws-serverless.drawio" download="architecture-aws-serverless.drawio">
            Download .drawio
          </a>
          <button
            type="button"
            className="btn icon-only"
            aria-label={dark ? "Switch to white" : "Switch to black"}
            onClick={onToggleTheme}
          >
            <Icon name="contrast" />
          </button>
        </div>
      </header>

      <main className="arch-main">
        <section className="arch-intro">
          <div>
            <h2>100% AWS Serverless Solution Architecture</h2>
            <p>
              End-to-end cloud architecture deployed in <code>us-east-1</code>: static React + Three.js delivery on{" "}
              <strong>AWS Amplify</strong> paired with an on-demand procedural 3D &amp; explainable ranking API on{" "}
              <strong>AWS Lambda Container Image</strong>.
            </p>
          </div>
          <div className="arch-actions">
            <a className="btn" href="/architecture/aws-serverless.svg" target="_blank" rel="noreferrer">
              Open full SVG ↗
            </a>
            <a
              className="btn solid"
              href="/architecture/aws-serverless.drawio"
              download="architecture-aws-serverless.drawio"
            >
              Download editable .drawio
            </a>
          </div>
        </section>

        <figure className="arch-diagram-frame">
          <img
            src="/architecture/aws-serverless.svg"
            alt="100% AWS Serverless Architecture diagram: GitHub and Docker CI deploying to AWS Amplify + CloudFront CDN and Amazon ECR + AWS Lambda Container Image + Function URL with IAM and CloudWatch"
          />
          <figcaption>
            Editable source tracked at <code>docs/architecture-aws-serverless.drawio</code> (uses native draw.io AWS4
            stencils).
          </figcaption>
        </figure>

        <section className="arch-layers" aria-label="Architecture components">
          {LAYERS.map((layer) => (
            <article className="arch-card" key={layer.title}>
              <h3>{layer.title}</h3>
              <p className="arch-spec mono">{layer.spec}</p>
              <p className="arch-body">{layer.body}</p>
            </article>
          ))}
        </section>
      </main>

      <LicenseFooter />
    </div>
  );
}
