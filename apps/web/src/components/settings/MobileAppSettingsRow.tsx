import { T, useGT } from "gt-react";
import { Link } from "@tanstack/react-router";

import { MOBILE_APP_URL } from "../../branding";
import { Button } from "../ui/button";
import { SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

export function MobileAppSettingsRow() {
  const setting = useSearchableSetting();
  const gt = useGT();
  return (
    <SettingsRow
      {...setting("mobile-app")}
      description={gt`Connect to your server from your phone or tablet.`}
      control={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            render={<a href={MOBILE_APP_URL} target="_blank" rel="noreferrer noopener" />}
          >
            <T>Build the app</T>
          </Button>
          <Button size="sm" variant="outline" render={<Link to="/settings/access" />}>
            <T>Pair a device</T>
          </Button>
        </div>
      }
    />
  );
}
