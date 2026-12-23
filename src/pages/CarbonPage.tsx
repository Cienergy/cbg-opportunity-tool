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
            Feedstock, site selection, technology, finance, and earthworks are available from the top ribbon. Carbon tracing will use the same selected location when that module is added.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
