import { Card, CardBody, PageIntro } from "../components/ui";

export function CarbonPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageIntro
        eyebrow="Carbon Tracing & Accounting"
        title="Carbon Tracing & Accounting"
        body="This module is on the platform list. The desk does not calculate carbon tracing yet."
      />
      <Card>
        <CardBody>
          <p className="text-sm text-muted">
            Location Suitability and Site Selection Optimizer can pin a location. Carbon tracing will use that pinned location when this module is added.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
