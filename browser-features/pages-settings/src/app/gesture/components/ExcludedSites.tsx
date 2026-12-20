/* -*- indent-tabs-mode: nil; js-indent-level: 2 -*-
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import styles from "@/components/common/settings-sections.module.css";
import { Button } from "@/components/common/button.tsx";
import { Input } from "@/components/common/input.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/common/card.tsx";
import {
  type ChangeEvent,
  type KeyboardEvent,
  useCallback,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Globe, Plus, X } from "lucide-react";
import type { MouseGestureConfig } from "@/types/pref.ts";
import {
  type ExcludePatternValidationError,
  validateExcludePattern,
} from "#features-chrome/common/mouse-gesture/exclusion-policy.ts";

interface ExcludedSitesProps {
  config: MouseGestureConfig;
  addExcludePattern: (pattern: string) => Promise<boolean>;
  removeExcludePattern: (pattern: string) => Promise<boolean>;
}

export function ExcludedSites({
  config,
  addExcludePattern,
  removeExcludePattern,
}: ExcludedSitesProps) {
  const { t } = useTranslation();
  const [newPattern, setNewPattern] = useState("");
  const [validationError, setValidationError] =
    useState<ExcludePatternValidationError>(null);
  const [showExamples, setShowExamples] = useState(false);

  const handleAddPattern = useCallback(async () => {
    const error = validateExcludePattern(newPattern, config.excludePatterns);
    if (error !== null) {
      setValidationError(error);
      return;
    }

    const trimmed = newPattern.trim();
    setValidationError(null);
    const saved = await addExcludePattern(trimmed);
    if (saved) {
      setNewPattern("");
    }
  }, [addExcludePattern, config.excludePatterns, newPattern]);

  const handleRemovePattern = useCallback(
    async (pattern: string) => {
      setValidationError(null);
      await removeExcludePattern(pattern);
    },
    [removeExcludePattern],
  );

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    setNewPattern(event.currentTarget.value);
    if (validationError !== null) {
      setValidationError(null);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void handleAddPattern();
    }
  };

  const validationMessage = validationError === "duplicate"
    ? t("mouseGesture.excludedSites.duplicateError")
    : validationError === "wildcard_only"
    ? t("mouseGesture.excludedSites.wildcardOnlyError")
    : null;

  return (
    <Card className={styles.section}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Globe className="size-5" />
          {t("mouseGesture.excludedSites.title")}
        </CardTitle>
        <CardDescription className={styles.description}>
          {t("mouseGesture.excludedSites.description")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input
            id="mouse-gesture-exclude-input"
            type="text"
            aria-label={t("mouseGesture.excludedSites.title")}
            placeholder={t("mouseGesture.excludedSites.patternPlaceholder")}
            value={newPattern}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            disabled={!config.enabled}
            className="flex-1"
          />
          <Button
            type="button"
            variant="primary"
            onClick={() => void handleAddPattern()}
            disabled={!config.enabled || !newPattern.trim()}
            className="flex items-center gap-2 shrink-0"
          >
            <Plus className="size-4" />
            {t("mouseGesture.excludedSites.add")}
          </Button>
        </div>

        {validationMessage && (
          <p role="alert" className="text-sm text-error">
            {validationMessage}
          </p>
        )}

        <details
          className="group"
          open={showExamples}
          onToggle={(event) =>
            setShowExamples((event.target as HTMLDetailsElement).open)}
        >
          <summary className="flex items-center gap-2 text-sm text-base-content/70 cursor-pointer hover:text-base-content transition-colors select-none">
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
            {t("mouseGesture.excludedSites.examples")}
          </summary>
          <div className="mt-3 bg-base-200/40 rounded-lg p-4 space-y-3">
            <div className="space-y-1">
              <code className="block bg-base-100 px-3 py-1.5 rounded border border-base-300 text-sm font-mono">
                tinkercad.com
              </code>
              <p className="text-xs text-base-content/70 pl-1">
                {t("mouseGesture.excludedSites.exampleDomain")}
              </p>
            </div>
            <div className="space-y-1">
              <code className="block bg-base-100 px-3 py-1.5 rounded border border-base-300 text-sm font-mono">
                *.google.com
              </code>
              <p className="text-xs text-base-content/70 pl-1">
                {t("mouseGesture.excludedSites.exampleWildcard")}
              </p>
            </div>
            <div className="space-y-1">
              <code className="block bg-base-100 px-3 py-1.5 rounded border border-base-300 text-sm font-mono">
                https://www.tinkercad.com/things/*/edit
              </code>
              <p className="text-xs text-base-content/70 pl-1">
                {t("mouseGesture.excludedSites.exampleFullUrl")}
              </p>
            </div>
          </div>
        </details>

        {config.excludePatterns.length > 0
          ? (
            <div className="space-y-2">
              {config.excludePatterns.map((pattern) => (
                <div
                  key={pattern}
                  className="group flex items-center justify-between bg-base-200/50 hover:bg-base-200/80 px-3 py-2.5 rounded-md transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Globe className="size-4 text-base-content/60 shrink-0" />
                    <code className="text-sm font-mono break-all">
                      {pattern}
                    </code>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => void handleRemovePattern(pattern)}
                    disabled={!config.enabled}
                    aria-label={`${t("mouseGesture.excludedSites.remove")}: ${pattern}`}
                    title={t("mouseGesture.excludedSites.remove")}
                    className="shrink-0"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          )
          : (
            <div className="flex items-center gap-3 py-4 px-3 border border-dashed border-base-300 rounded-md">
              <Globe className="size-5 text-base-content/40 shrink-0" />
              <p className="text-sm text-base-content/60">
                {t("mouseGesture.excludedSites.noPatterns")}
              </p>
            </div>
          )}
      </CardContent>
    </Card>
  );
}
