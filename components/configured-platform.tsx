import Platform from "./platform";
import { inspectConfig } from "@/lib/config";

export default function ConfiguredPlatform() {
  const config = inspectConfig(process.env);
  if (config.mode === "incomplete")
    return (
      <main className="loading">
        <section className="panel" style={{ maxWidth: 580, margin: 24 }}>
          <h1>Setup is in progress.</h1>
          <p>
            Live services are only partially configured. Ask the platform
            administrator to run <code>npm run check:live</code> and complete
            the server configuration.
          </p>
          <p>
            Your administrator can continue setup without exposing credentials
            here.
          </p>
        </section>
      </main>
    );
  return <Platform demo={config.mode === "demo"} />;
}
