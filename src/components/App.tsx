import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
  Checkbox,
  CircularProgress,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank';
import CheckBoxIcon from '@mui/icons-material/CheckBox';
import CloseIcon from '@mui/icons-material/Close';
import { AppProps } from '../types';
import muiSetup from './mui-setup';

type OthersOption = 'default' | 'original' | 'null';

interface GroupDefinition {
  id: string;
  name: string;
  values: string[];
}

const OTHERS_OPTIONS: Array<{ value: OthersOption; label: string }> = [
  { value: 'default', label: 'Others (default)' },
  { value: 'original', label: 'Others as original values' },
  { value: 'null', label: 'Others as nulls' },
];

const createGroup = (name?: string): GroupDefinition => ({
  id: Math.random().toString(36).slice(2, 11),
  name: name ?? '',
  values: [] as string[],
});

const defaultGroups = () => [createGroup('Group 1'), createGroup('Group 2')];

const escapeQlikString = (value: string) => value.replace(/'/g, "''");

const fieldIdentifier = (fieldName: string) => `[${fieldName}]`;

const icon = <CheckBoxOutlineBlankIcon fontSize="small" />;
const checkedIcon = <CheckBoxIcon fontSize="small" />;

const App: React.FC<AppProps> = ({ app, layout }) => {
  const direction = (layout as { props?: { direction?: 'ltr' | 'rtl'; theme?: string } })?.props?.direction;
  const themeVariant = (layout as { props?: { theme?: string } })?.props?.theme === 'qlik-dark' ? 'dark' : 'light';

  const { baseTheme, dialogTheme } = useMemo(
    () => muiSetup(direction, themeVariant),
    [direction, themeVariant],
  );

  const [open, setOpen] = useState(false);
  const [masterItemName, setMasterItemName] = useState('');
  const [fields, setFields] = useState<string[]>([]);
  const [fieldsLoading, setFieldsLoading] = useState(false);
  const [fieldsError, setFieldsError] = useState<string | null>(null);
  const [selectedField, setSelectedField] = useState('');
  const [fieldValues, setFieldValues] = useState<string[]>([]);
  const [fieldValuesLoading, setFieldValuesLoading] = useState(false);
  const [fieldValuesError, setFieldValuesError] = useState<string | null>(null);
  const [groups, setGroups] = useState<GroupDefinition[]>(() => defaultGroups());
  const [othersSetting, setOthersSetting] = useState<OthersOption>('default');
  const [othersLabel, setOthersLabel] = useState('Others');
  const [uniqueAssignments, setUniqueAssignments] = useState(true);
  const [savingDimension, setSavingDimension] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  const sanitizedGroups = useCallback(
    (incoming: GroupDefinition[]): GroupDefinition[] => {
      const allowedValues = new Set(fieldValues);
      const trimmed = incoming.map((group) => {
        const filtered = group.values.filter((value) => allowedValues.has(value));
        const unique = Array.from(new Set(filtered));
        return { ...group, values: unique };
      });

      if (!uniqueAssignments) {
        return trimmed;
      }

      const seen = new Set<string>();
      return trimmed.map((group) => {
        const nextValues: string[] = [];
        group.values.forEach((value) => {
          if (!seen.has(value)) {
            seen.add(value);
            nextValues.push(value);
          }
        });
        return { ...group, values: nextValues };
      });
    },
    [fieldValues, uniqueAssignments],
  );

  const updateGroups = useCallback(
    (updater: (current: GroupDefinition[]) => GroupDefinition[]) => {
      setGroups((current) => sanitizedGroups(updater(current)));
    },
    [sanitizedGroups],
  );

  const handleOpen = () => {
    setOpen(true);
  };

  const resetDialogState = () => {
    setMasterItemName('');
    setSelectedField('');
    setFieldValues([]);
    setFieldValuesError(null);
    setFieldValuesLoading(false);
    setGroups(defaultGroups());
    setOthersSetting('default');
    setOthersLabel('Others');
    setUniqueAssignments(true);
    setActionMessage(null);
    setActionError(null);
    setCopyMessage(null);
    setCopyError(null);
  };

  const handleClose = () => {
    setOpen(false);
    resetDialogState();
  };

  useEffect(() => {
    if (!open || !app) {
      return;
    }

    let cancelled = false;
    let sessionId: string | undefined;

    const fetchFields = async () => {
      setFieldsLoading(true);
      setFieldsError(null);

      try {
        const sessionObject = await app.createSessionObject({
          qInfo: {
            qId: '',
            qType: 'FieldList',
          },
          qFieldListDef: {
            qShowSystem: false,
            qShowHidden: false,
            qShowSemantic: false,
            qShowSrcTables: false,
          },
        });

        sessionId = sessionObject.id;
        const layoutResponse = await sessionObject.getLayout();
        if (cancelled) {
          return;
        }

        const items = layoutResponse?.qFieldList?.qItems ?? [];
        const names = items
          .map((item: { qName: string }) => item.qName)
          .filter(Boolean)
          .sort((a: string, b: string) => a.localeCompare(b));
        setFields(names);
      } catch (error) {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : 'Unable to fetch fields.';
          setFieldsError(message);
        }
      } finally {
        if (!cancelled) {
          setFieldsLoading(false);
        }

        if (sessionId) {
          try {
            await app.destroySessionObject(sessionId);
          } catch (err) {
            // ignore destroy errors
          }
        }
      }
    };

    fetchFields();

    return () => {
      cancelled = true;
      if (sessionId) {
        app
          .destroySessionObject(sessionId)
          .catch(() => {
            // ignore destroy errors on cleanup
          });
      }
    };
  }, [open, app]);

  useEffect(() => {
    if (!open || !app || !selectedField) {
      setFieldValues([]);
      setFieldValuesError(null);
      setFieldValuesLoading(false);
      return;
    }

    let cancelled = false;

    const fetchFieldValues = async () => {
      setFieldValuesLoading(true);
      setFieldValuesError(null);

      try {
        const expressionText = `Concat(distinct [${selectedField}], ',')`;
        const response = await app.evaluate(expressionText);
        if (cancelled) {
          return;
        }

        const responseText = typeof response === 'string' ? response : String(response ?? '');
        const values = responseText
          .split(',')
          .map((value: string) => value.trim())
          .filter((value: string) => value.length > 0);

        const uniqueValues = Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
        setFieldValues(uniqueValues);
      } catch (error) {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : 'Unable to fetch field values.';
          setFieldValuesError(message);
          setFieldValues([]);
        }
      } finally {
        if (!cancelled) {
          setFieldValuesLoading(false);
        }
      }
    };

    fetchFieldValues();

    return () => {
      cancelled = true;
    };
  }, [open, app, selectedField]);

  useEffect(() => {
    setGroups((current) => sanitizedGroups(current));
  }, [fieldValues, sanitizedGroups]);

  useEffect(() => {
    setGroups((current) => sanitizedGroups(current));
  }, [uniqueAssignments, sanitizedGroups]);

  useEffect(() => {
    if (!copyMessage) {
      return;
    }
    const timeout = setTimeout(() => setCopyMessage(null), 3000);
    return () => clearTimeout(timeout);
  }, [copyMessage]);

  const groupValueOptions = useMemo(() => {
    if (!groups.length) {
      return new Map<string, string[]>();
    }

    if (!uniqueAssignments) {
      const options = new Map<string, string[]>();
      groups.forEach((group) => {
        options.set(group.id, fieldValues);
      });
      return options;
    }

    const valueCounts = new Map<string, number>();
    groups.forEach((group) => {
      group.values.forEach((value) => {
        valueCounts.set(value, (valueCounts.get(value) || 0) + 1);
      });
    });

    const options = new Map<string, string[]>();
    groups.forEach((group) => {
      const available = fieldValues.filter((value) => {
        if (group.values.includes(value)) {
          return true;
        }
        const count = valueCounts.get(value) || 0;
        return count === 0;
      });
      options.set(group.id, available);
    });
    return options;
  }, [groups, fieldValues, uniqueAssignments]);

  const validGroups = useMemo(
    () => groups.filter((group) => group.name.trim().length > 0 && group.values.length > 0),
    [groups],
  );

  const expression = useMemo(() => {
    if (!selectedField || validGroups.length === 0) {
      return '';
    }

    const identifier = fieldIdentifier(selectedField);

    const fallback = (() => {
      switch (othersSetting) {
        case 'original':
          return identifier;
        case 'null':
          return 'Null()';
        case 'default':
        default: {
          const label = othersLabel.trim() || 'Others';
          return `'${escapeQlikString(label)}'`;
        }
      }
    })();

    return validGroups.reduceRight((acc, group) => {
      const condition = group.values
        .map((value) => `${identifier} = '${escapeQlikString(value)}'`)
        .join(' OR ');

      const groupLabel = escapeQlikString(group.name.trim());
      return `If(${condition}, '${groupLabel}', ${acc})`;
    }, fallback);
  }, [selectedField, validGroups, othersSetting, othersLabel]);

  const canCreateDimension = Boolean(
    app &&
      masterItemName.trim().length > 0 &&
      selectedField &&
      validGroups.length > 0 &&
      expression &&
      !savingDimension,
  );

  const handleAddGroup = () => {
    updateGroups((current) => [...current, createGroup(`Group ${current.length + 1}`)]);
  };

  const handleRemoveGroup = (id: string) => {
    setGroups((current) => {
      if (current.length <= 1) {
        return current;
      }
      return current.filter((group) => group.id !== id);
    });
  };

  const handleGroupNameChange = (id: string, name: string) => {
    setGroups((current) => current.map((group) => (group.id === id ? { ...group, name } : group)));
  };

  const handleGroupValuesChange = (id: string, values: string[]) => {
    updateGroups((current) => current.map((group) => (group.id === id ? { ...group, values } : group)));
  };

  const handleFieldSelect = (_: React.SyntheticEvent<Element, Event>, value: string | null) => {
    const nextField = value ?? '';
    setSelectedField(nextField);
    setFieldValues([]);
    setFieldValuesError(null);
    setFieldValuesLoading(false);
    setGroups((current) => {
      if (!nextField) {
        return defaultGroups();
      }
      return current.map((group, index) => ({
        ...group,
        name: group.name || `Group ${index + 1}`,
        values: [] as string[],
      }));
    });
  };

  const handleOthersSelect = (value: OthersOption) => {
    setOthersSetting(value);
    if (value !== 'default') {
      setOthersLabel('Others');
    }
  };

  const handleUniqueAssignmentsChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setUniqueAssignments(event.target.checked);
  };

  const handleCreateDimension = async () => {
    if (!app || !expression) {
      return;
    }

    setSavingDimension(true);
    setActionMessage(null);
    setActionError(null);

    const title = masterItemName.trim();

    try {
      const dimension = await app.createDimension({
        qInfo: {
          qId: '',
          qType: 'dimension',
        },
        qDim: {
          qGrouping: 'N',
          qFieldDefs: [`=${expression}`],
          qFieldLabels: [title],
          qLabelExpression: '',
        },
        qMetaDef: {
          title,
          tags: ['sn-custom-groups'],
        },
      });

      await dimension?.publish?.();
      setActionMessage('Dimension created and published successfully.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to create dimension.';
      setActionError(message);
    } finally {
      setSavingDimension(false);
    }
  };

  const handleCopyExpression = async () => {
    if (!expression) {
      return;
    }

    const fallbackCopy = (text: string) => {
      if (typeof document === 'undefined') {
        return false;
      }
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textarea);
      return success;
    };

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && 'writeText' in navigator.clipboard) {
        await navigator.clipboard.writeText(expression);
      } else if (!fallbackCopy(expression)) {
        throw new Error('Clipboard access is unavailable.');
      }
      setCopyError(null);
      setCopyMessage('Expression copied to clipboard.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to copy expression.';
      setCopyMessage(null);
      setCopyError(message);
    }
  };

  return (
    <ThemeProvider theme={baseTheme}>
      <Box
        sx={{
          height: '100%',
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: 2,
        }}
      >
        <Button variant="contained" color="primary" onClick={handleOpen} sx={{ minWidth: 180 }}>
          Create group
        </Button>
        <ThemeProvider theme={dialogTheme}>
          <Dialog open={open} onClose={handleClose} fullWidth maxWidth="md">
            <DialogTitle
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                pb: 0,
                minHeight: 56,
              }}
            >
              <Typography variant="h6" component="span">
                Create group
              </Typography>
              <IconButton
                aria-label="Close dialog"
                onClick={handleClose}
                size="small"
                sx={{ width: 32, height: 32 }}
              >
                <CloseIcon />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers>
              <Stack spacing={3}>
                {!app && (
                  <Alert severity="warning">
                    App context is not available. Connect to an app to create custom groups.
                  </Alert>
                )}

                {fieldsError && <Alert severity="error">{fieldsError}</Alert>}
                {fieldValuesError && <Alert severity="error">{fieldValuesError}</Alert>}
                {actionError && <Alert severity="error">{actionError}</Alert>}
                {copyError && <Alert severity="error">{copyError}</Alert>}
                {actionMessage && <Alert severity="success">{actionMessage}</Alert>}
                {copyMessage && <Alert severity="success">{copyMessage}</Alert>}

                <TextField
                  label="Master item name"
                  value={masterItemName}
                  onChange={(event) => setMasterItemName(event.target.value)}
                  fullWidth
                  required
                  sx={{ mt: 2 }}
                />

                <Autocomplete<string, false, false, false>
                  options={fields}
                  value={selectedField || null}
                  onChange={handleFieldSelect}
                  loading={fieldsLoading}
                  disabled={!app}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Field"
                      placeholder="Start typing to search fields"
                      InputProps={{
                        ...params.InputProps,
                        endAdornment: (
                          <>
                            {fieldsLoading ? (
                              <CircularProgress color="inherit" size={16} sx={{ mr: 1 }} />
                            ) : null}
                            {params.InputProps.endAdornment}
                          </>
                        ),
                      }}
                    />
                  )}
                  noOptionsText={fieldsLoading ? 'Loading…' : 'No fields available'}
                  clearOnEscape
                />

                <Divider />

                <Stack spacing={2}>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={2}
                    alignItems={{ xs: 'flex-start', sm: 'center' }}
                    justifyContent="space-between"
                  >
                    <Typography variant="h6">Groups</Typography>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', sm: 'center' }}>
                      <FormControlLabel
                        control={<Switch checked={uniqueAssignments} onChange={handleUniqueAssignmentsChange} />}
                        label="Enforce unique values"
                      />
                      <Button
                        variant="outlined"
                        startIcon={<AddIcon />}
                        onClick={handleAddGroup}
                        disabled={!selectedField || fieldValuesLoading}
                      >
                        Add group
                      </Button>
                    </Stack>
                  </Stack>

                  {!selectedField && (
                    <Typography variant="body2" color="text.secondary">
                      Select a field to load values for your groups.
                    </Typography>
                  )}

                  <Stack spacing={2}>
                    {groups.map((group) => (
                      <Paper key={group.id} variant="outlined" sx={{ p: 2 }}>
                        <Stack spacing={2}>
                          <Stack direction="row" spacing={2} alignItems="center">
                            <TextField
                              label="Group name"
                              value={group.name}
                              onChange={(event) => handleGroupNameChange(group.id, event.target.value)}
                              fullWidth
                            />
                            <Tooltip title={groups.length <= 1 ? 'At least one group is required' : 'Remove group'}>
                              <span>
                                <IconButton
                                  aria-label="Remove group"
                                  color="error"
                                  onClick={() => handleRemoveGroup(group.id)}
                                  disabled={groups.length <= 1}
                                  size="small"
                                  sx={{ width: 32, height: 32 }}
                                >
                                  <DeleteIcon />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </Stack>
                          <Autocomplete<string, true, false, false>
                            multiple
                            options={groupValueOptions.get(group.id) ?? []}
                            value={group.values}
                            onChange={(_, values) => handleGroupValuesChange(group.id, values)}
                            disableCloseOnSelect
                            loading={fieldValuesLoading}
                            renderOption={(props, option, { selected }) => (
                              <li {...props}>
                                <Checkbox icon={icon} checkedIcon={checkedIcon} style={{ marginRight: 8 }} checked={selected} />
                                {option}
                              </li>
                            )}
                            renderInput={(params) => (
                              <TextField
                                {...params}
                                label="Assign field values"
                                placeholder={selectedField ? 'Select values' : 'Select a field first'}
                                InputProps={{
                                  ...params.InputProps,
                                  endAdornment: (
                                    <>
                                      {fieldValuesLoading ? (
                                        <CircularProgress color="inherit" size={16} sx={{ mr: 1 }} />
                                      ) : null}
                                      {params.InputProps.endAdornment}
                                    </>
                                  ),
                                }}
                              />
                            )}
                            renderTags={(value, getTagProps) =>
                              value.map((option, tagIndex) => (
                                <Chip label={option} {...getTagProps({ index: tagIndex })} key={option} />
                              ))
                            }
                            disabled={!selectedField || fieldValuesLoading || fieldValues.length === 0}
                          />
                        </Stack>
                      </Paper>
                    ))}
                  </Stack>
                </Stack>

                <Divider />

                <Stack spacing={2.5}>
                  <Autocomplete<typeof OTHERS_OPTIONS[number], false, true, false>
                    options={OTHERS_OPTIONS}
                    value={OTHERS_OPTIONS.find((option) => option.value === othersSetting) ?? OTHERS_OPTIONS[0]}
                    getOptionLabel={(option) => option.label}
                    isOptionEqualToValue={(option, value) => option.value === value.value}
                    disableClearable
                    onChange={(_, option) => option && handleOthersSelect(option.value)}
                    renderInput={(params) => <TextField {...params} label="Others" />}
                  />
                  {othersSetting === 'default' && (
                    <TextField
                      label="Others group name"
                      value={othersLabel}
                      onChange={(event) => setOthersLabel(event.target.value)}
                      helperText="This label is used for values that do not match the defined groups."
                      sx={{ mt: 0.5 }}
                    />
                  )}
                </Stack>

                <Accordion>
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Typography>Generated expression</Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Stack spacing={2}>
                      <Stack direction="row" spacing={1} justifyContent="flex-end">
                        <Button
                          variant="outlined"
                          size="small"
                          startIcon={<ContentCopyIcon />}
                          onClick={handleCopyExpression}
                          disabled={!expression}
                        >
                          Copy expression
                        </Button>
                      </Stack>
                      <TextField
                        value={expression || 'Select a field and configure groups to generate an expression.'}
                        multiline
                        minRows={4}
                        fullWidth
                        InputProps={{ readOnly: true }}
                      />
                    </Stack>
                  </AccordionDetails>
                </Accordion>
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={handleClose}>Close</Button>
              <Button
                variant="contained"
                color="primary"
                onClick={handleCreateDimension}
                disabled={!canCreateDimension}
                sx={{ minWidth: 180 }}
              >
                {savingDimension ? 'Creating…' : 'Create dimension'}
              </Button>
            </DialogActions>
          </Dialog>
        </ThemeProvider>
      </Box>
    </ThemeProvider>
  );
};

export default App;
