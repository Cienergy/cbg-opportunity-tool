import { Card, CardBody, PageIntro } from "../components/ui";

export function EarthworksPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageIntro
        eyebrow="Earthworks Estimation"
        title="Earthworks Estimation"
        body="This module is on the platform list. The desk does not open earthworks yet."
      />
      <Card>
        <CardBody>
          <p className="text-sm text-muted">
            Earthworks will use the pinned location when this module is added.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
