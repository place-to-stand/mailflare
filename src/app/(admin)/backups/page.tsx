"use client";

import { useRef, useState } from "react";
import { RestoreDialog } from "@/components/backups/restore-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  Download,
  MoreVertical,
  Play,
  RefreshCw,
  Save,
  Settings,
  Trash2,
  Upload,
} from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { TranslationKey } from "@/lib/i18n/types";
import type { BackupItem, BackupSettings } from "./types";
import { PageHeader, SectionHeading, Skeleton, Table, TableAction, TableDate } from "@/design-system";
import {
  WEEKDAYS,
  downloadBackup,
  fetchBackups,
  formatBackupSize,
  getStatusClass,
  removeBackup,
  previewRestore,
  restoreBackup,
  saveBackupSettings,
  startBackup,
} from "./utils";

export default function BackupsPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const restoreInput = useRef<HTMLInputElement | null>(null);
  const savedSettings = useRef<BackupSettings | null>(null);
  // Local edits to the backup settings; until the first edit the loaded settings are shown.
  const [editedSettings, setSettings] = useState<BackupSettings | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const backups = useQuery({
    queryKey: ["backups"],
    queryFn: fetchBackups,
    refetchInterval: (query) =>
      query.state.data?.backups.some(
        (backup) => backup.status === "queued" || backup.status === "running",
      )
        ? 5000
        : false,
  });

  const settings = editedSettings ?? backups.data?.settings ?? null;
  const lastSavedSettings = () => savedSettings.current ?? backups.data?.settings ?? null;

  const saveSettings = useMutation({
    mutationFn: saveBackupSettings,
    onSuccess: (_data, nextSettings) => {
      savedSettings.current = nextSettings;
      setSettingsOpen(false);
      return queryClient.invalidateQueries({ queryKey: ["backups"] });
    },
  });

  const autoSaveSettings = useMutation({
    mutationFn: saveBackupSettings,
    onMutate: (nextSettings) => setSettings(nextSettings),
    onSuccess: (_data, nextSettings) => { savedSettings.current = nextSettings; },
    onError: () => { const saved = lastSavedSettings(); if (saved) setSettings(saved); },
  });

  const runBackup = useMutation({
    mutationFn: startBackup,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["backups"] }),
  });

  const deleteBackup = useMutation({
    mutationFn: removeBackup,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["backups"] }),
  });

  const download = useMutation({ mutationFn: downloadBackup });
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const error =
    backups.error ||
    saveSettings.error ||
    autoSaveSettings.error ||
    runBackup.error ||
    deleteBackup.error ||
    download.error;
  const configuration = backups.data?.configuration;
  const backupConfigured = configuration?.configured === true;

  return (
    <div className="space-y-6">
      <PageHeader title={t("backups.title")} description={t("backups.description")} primaryAction={<><div className="flex items-center gap-2">
          <Input
            ref={restoreInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) setRestoreFile(file);
            }}
          />
          <Button onClick={() => runBackup.mutate()} disabled={runBackup.isPending || !backupConfigured}>
            <Play size={18} />
            {runBackup.isPending ? t("backups.starting") : t("backups.backUp")}
          </Button>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button type="button" variant="outline" className="h-10 w-10 px-0" aria-label={t("backups.actions")}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-48 rounded-lg border border-neutral-200 bg-white p-1 text-sm shadow-lg">
                <DropdownMenu.Item onSelect={() => restoreInput.current?.click()} className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-neutral-900 outline-none hover:bg-neutral-100 focus:bg-neutral-100 data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
                  <Upload className="h-4 w-4" />
                  {t("backups.restore")}
                </DropdownMenu.Item>
                <DropdownMenu.Item disabled={!settings || autoSaveSettings.isPending} onSelect={() => setSettingsOpen(true)} className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-neutral-900 outline-none hover:bg-neutral-100 focus:bg-neutral-100 data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
                  <Settings className="h-4 w-4" />
                  {t("backups.settings")}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div></>} />

      {restoreFile ? <RestoreDialog file={restoreFile} preview={previewRestore} restore={restoreBackup} onClose={() => setRestoreFile(null)} /> : null}

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-h-[calc(100vh-4rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("backups.tablesTitle")}</DialogTitle>
            <DialogDescription>{t("backups.tablesDescription")}</DialogDescription>
          </DialogHeader>
          {settings && <div className="space-y-5">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0"><p className="text-sm font-medium text-fg">{t("backups.system")}</p><p className="mt-1 text-xs text-fg-muted">{t("backups.systemNote")}</p></div>
                <Switch checked disabled onCheckedChange={() => undefined} aria-label={t("backups.backUpGroup", { group: t("backups.system") })} />
              </div>
              <p className="pt-2 text-sm font-medium text-fg">{t("backups.apps")}</p>
              {(backups.data?.sections ?? []).map((section) => {
                const name = section.name || t("backups.other");
                const enabled = section.required || !settings.excludedTableGroups.includes(section.id);
                return <div key={section.id} className="flex items-center justify-between gap-4">
                  <p className="min-w-0 text-sm text-fg">{name}</p>
                  <Switch checked={enabled} disabled={section.required} onCheckedChange={(checked) => setSettings({ ...settings, excludedTableGroups: checked ? settings.excludedTableGroups.filter((id) => id !== section.id) : [...settings.excludedTableGroups, section.id] })} aria-label={t("backups.backUpGroup", { group: name })} />
                </div>;
              })}
            </div>
            {saveSettings.error && <p role="alert" className="text-sm text-red-700">{saveSettings.error instanceof Error ? saveSettings.error.message : t("backups.saveSettingsFailed")}</p>}
            <Button onClick={() => saveSettings.mutate(settings)} disabled={saveSettings.isPending}><Save className="h-4 w-4" />{saveSettings.isPending ? t("common.saving") : t("backups.saveSettings")}</Button>
          </div>}
        </DialogContent>
      </Dialog>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error instanceof Error ? error.message : t("backups.operationFailed")}
        </p>
      )}

      {configuration && !configuration.configured && (
        <Card className="rounded-3xl border border-amber-200 bg-amber-50 p-6">
          <CardHeader className="py-0">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <CardTitle className="text-amber-950">
                  {t("backups.setupTitle")}
                </CardTitle>
                <CardDescription className="mt-1 text-amber-800">
                  {t("backups.setupDescription")}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-5">
            <div className="flex flex-wrap items-center gap-2">
              {configuration.missing.map((item) => (
                <Badge
                  key={item}
                  variant="outline"
                  className="border-amber-300 bg-white/70 text-amber-900"
                >
                  {item}
                </Badge>
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="ml-auto border-amber-300 bg-white/70"
                disabled={backups.isFetching}
                onClick={() => void backups.refetch()}
              >
                <RefreshCw
                  className={`h-4 w-4 ${backups.isFetching ? "animate-spin" : ""}`}
                />
                {t("backups.checkAgain")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <section className="space-y-4">
      <SectionHeading title={t("backups.automatic")} description={t("backups.scheduleNote")} />
      <Card className="rounded-3xl border-0 bg-white p-6">
        <CardContent className="space-y-5">
          {!settings && backups.isLoading && (
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-medium">{t("backups.enableAutomatic")}</p>
              <Skeleton className="h-6 w-10 rounded-full" />
            </div>
          )}
          {settings && (
            <>
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="automatic-backup-switch">{t("backups.enableAutomatic")}</Label>
                <Switch
                  id="automatic-backup-switch"
                  checked={settings.enabled}
                  disabled={autoSaveSettings.isPending}
                  onCheckedChange={(enabled) => autoSaveSettings.mutate({ ...settings, enabled })}
                />
              </div>
              {settings.enabled && (
                <>
                  <div className="grid gap-4">
                    <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="schedule-type" className="flex-1">{t("backups.frequency")}</Label>
                      <Select
                        id="schedule-type"
                        value={settings.scheduleType}
                        containerClassName="w-1/2 max-w-52 shrink-0 text-sm"
                        disabled={autoSaveSettings.isPending}
                        onChange={(event) => {
                          const scheduleType = event.target
                            .value as BackupSettings["scheduleType"];
                          autoSaveSettings.mutate({
                            ...settings,
                            scheduleType,
                            scheduleValue:
                              scheduleType === "weekly"
                                ? 1
                                : scheduleType === "monthly"
                                  ? 1
                                  : null,
                          });
                        }}
                        className="px-3 py-2"
                      >
                        <option value="daily">{t("backups.daily")}</option>
                        <option value="weekly">{t("backups.weekly")}</option>
                        <option value="monthly">{t("backups.monthly")}</option>
                      </Select>
                    </div>

                    {settings.scheduleType === "weekly" && (
                      <div className="flex items-center justify-between gap-4">
                        <Label htmlFor="weekday">{t("backups.dayOfWeek")}</Label>
                        <Select
                          id="weekday"
                          value={settings.scheduleValue ?? 1}
                          containerClassName="w-1/2 max-w-52 shrink-0"
                          disabled={autoSaveSettings.isPending}
                          onChange={(event) =>
                            autoSaveSettings.mutate({
                              ...settings,
                              scheduleValue: Number(event.target.value),
                            })
                          }
                          
                        className="px-3 py-2 text-sm"
                        >
                          {WEEKDAYS.map((day) => (
                            <option key={day.value} value={day.value}>
                              {t(day.labelKey)}
                            </option>
                          ))}
                        </Select>
                      </div>
                    )}

                    {settings.scheduleType === "monthly" && (
                      <div className="flex items-center justify-between gap-4">
                        <Label htmlFor="month-day">{t("backups.dayOfMonth")}</Label>
                        <Input
                          id="month-day"
                          className="w-1/2 max-w-52 shrink-0"
                          type="number"
                          min={1}
                          max={28}
                          value={settings.scheduleValue ?? 1}
                          disabled={autoSaveSettings.isPending}
                          onChange={(event) =>
                            setSettings({
                              ...settings,
                              scheduleValue: Number(event.target.value),
                            })
                          }
                          onBlur={(event) => {
                            if (event.currentTarget.checkValidity()) autoSaveSettings.mutate(settings);
                            else setSettings({ ...settings, scheduleValue: lastSavedSettings()?.scheduleValue ?? 1 });
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid gap-4 border-t border-neutral-100 pt-5">
                    <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="retention-switch">{t("backups.deleteOld")}</Label>
                      <Switch
                        id="retention-switch"
                        checked={settings.retentionEnabled}
                        disabled={autoSaveSettings.isPending}
                        onCheckedChange={(retentionEnabled) =>
                          autoSaveSettings.mutate({
                            ...settings,
                            retentionEnabled,
                          })
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <Label htmlFor="retention-days">
                        {t("backups.deleteOlderThan")}
                      </Label>
                      <div className="flex w-1/2 max-w-52 shrink-0 items-center gap-2 relative">
                        <Input
                          id="retention-days"
                          className="min-w-0"
                          type="number"
                          min={1}
                          max={3650}
                          value={settings.retentionDays}
                          disabled={!settings.retentionEnabled || autoSaveSettings.isPending}
                          onChange={(event) =>
                            setSettings({
                              ...settings,
                              retentionDays: Number(event.target.value),
                            })
                          }
                          onBlur={(event) => {
                            if (event.currentTarget.checkValidity()) autoSaveSettings.mutate(settings);
                            else setSettings({ ...settings, retentionDays: lastSavedSettings()?.retentionDays ?? 30 });
                          }}
                        />
                        <span className="text-sm text-neutral-500 absolute z-10 right-6">{t("backups.days")}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>
      </section>

      <section className="space-y-4">
        <SectionHeading title={t("backups.history")} />
        <Table aria-label={t("backups.history")} className="min-w-[720px]">
          <thead>
            <tr>
              <th scope="col">{t("backups.col.file")}</th>
              <th scope="col">{t("backups.col.status")}</th>
              <th scope="col">{t("backups.col.size")}</th>
              <th scope="col">{t("backups.col.created")}</th>
              <th scope="col"><span className="sr-only">{t("backups.col.actions")}</span></th>
            </tr>
          </thead>
          <tbody>
            {backups.isLoading &&
              Array.from({ length: 5 }, (_, index) => (
                <tr key={index}>
                  <td><Skeleton className="h-9 w-56" /></td>
                  <td><Skeleton className="h-6 w-20" /></td>
                  <td><Skeleton className="h-4 w-16" /></td>
                  <td><Skeleton className="h-4 w-16" /></td>
                  <td />
                </tr>
              ))}
            {!backups.isLoading && (backups.data?.backups ?? []).length === 0 && (
              <tr>
                <td colSpan={5} className="text-fg-muted">{t("backups.none")}</td>
              </tr>
            )}
            {(backups.data?.backups ?? []).map((backup: BackupItem) => (
              <tr key={backup.id} className="group">
                <td className="w-full max-w-0">
                  <p className="truncate font-medium text-fg">{backup.filename ?? backup.id}</p>
                  <p className="truncate text-xs text-fg-muted">
                    {backup.trigger === "manual" ? t("backups.manual") : t("backups.scheduled")}
                    {backup.error ? `: ${backup.error}` : ""}
                  </p>
                </td>
                <td>
                  <Badge variant="outline" className={getStatusClass(backup.status)}>
                    {t(`backups.status.${backup.status}` as TranslationKey)}
                  </Badge>
                </td>
                <td className="whitespace-nowrap text-fg-muted">{formatBackupSize(backup.size)}</td>
                <td className="whitespace-nowrap text-fg-muted"><TableDate value={backup.createdAt} /></td>
                <td>
                  <div className="flex justify-end gap-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
                    <TableAction
                      label={t("backups.download")}
                      name={backup.filename ?? backup.id}
                      disabled={backup.status !== "completed" || download.isPending}
                      onClick={() => download.mutate(backup)}
                    >
                      <Download className="h-4 w-4" />
                    </TableAction>
                    <TableAction
                      label={t("backups.delete")}
                      name={backup.filename ?? backup.id}
                      disabled={deleteBackup.isPending || backup.status === "queued" || backup.status === "running"}
                      onClick={() => deleteBackup.mutate(backup.id)}
                    >
                      <Trash2 className="h-4 w-4 text-danger" />
                    </TableAction>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </section>
    </div>
  );
}
