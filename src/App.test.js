import { fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { resolveActiveTab } from './components/TabNavigation';
import { useAppState } from './hooks/useAppState';
import { fetchSheetData, fetchBlacklistedTeams, fetchTeamNotes } from './utils/fetchSheetData';

jest.mock('./utils/fetchSheetData', () => ({
  __esModule: true,
  default: jest.fn(),
  fetchSheetData: jest.fn(),
  fetchBlacklistedTeams: jest.fn(),
  fetchTeamNotes: jest.fn(),
}));

jest.mock('./hooks/useAppState', () => {
  const actual = jest.requireActual('./hooks/useAppState');
  return {...actual, useAppState: jest.fn(actual.useAppState)};
});

beforeEach(() => {
  useAppState.mockImplementation(jest.requireActual('./hooks/useAppState').useAppState);
});

test('renders initial loading skeleton', () => {
  const pending = new Promise(() => {});
  fetchSheetData.mockReturnValue(pending);
  fetchBlacklistedTeams.mockReturnValue(pending);
  fetchTeamNotes.mockReturnValue(pending);

  const { container } = render(<App />);
  expect(container.querySelector('.animate-pulse')).toBeInTheDocument();
});

test('applies and resets dashboard filters from the main app', async () => {
  fetchSheetData.mockResolvedValue([
    {DATE: '2026-10-10', COUNTRY: 'Spain', LEAGUE: 'La Liga', HOME_TEAM: 'A', AWAY_TEAM: 'B',
      BET_TYPE: 'Win', BET_SELECTION: 'Home Win', TEAM_INCLUDED: 'A', RESULT: 'Win'},
    {DATE: '2026-10-11', COUNTRY: 'Portugal', LEAGUE: 'Primeira Liga', HOME_TEAM: 'C', AWAY_TEAM: 'D',
      BET_TYPE: 'Win', BET_SELECTION: 'Away Win', TEAM_INCLUDED: 'D', RESULT: 'Loss'},
  ]);
  fetchBlacklistedTeams.mockResolvedValue([]);
  fetchTeamNotes.mockResolvedValue([]);
  const priorFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ok: true, json: async () => []});
  try {
    render(<App />);
    const overview = within(await screen.findByRole('region', {name: 'Historical overview'}));
    expect(overview.getByText('50.0%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Show filters'}));
    fireEvent.change(screen.getByRole('combobox', {name: 'Country'}), {target: {value: 'spain'}});
    expect(screen.getByText('1 active filter')).toBeInTheDocument();
    expect(overview.getByText('100.0%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Hide filters'}));
    fireEvent.click(screen.getByRole('button', {name: 'Reset filters'}));
    expect(screen.getByText('0 active filters')).toBeInTheDocument();
    expect(overview.getByText('50.0%')).toBeInTheDocument();
  } finally {
    global.fetch = priorFetch;
  }
});


test.each(['analytics', 'odds', 'teamUpload', 'invalid-view'])('falls back from %s and keeps Bet Recommendations and Performance reachable', async restoredTab => {
  const actual = jest.requireActual('./hooks/useAppState').useAppState;
  useAppState.mockImplementation(() => {
    const state = actual();
    return {...state, activeTab: state.activeTab === 'data' ? restoredTab : state.activeTab};
  });
  fetchSheetData.mockResolvedValue([]);
  fetchBlacklistedTeams.mockResolvedValue([]);
  fetchTeamNotes.mockResolvedValue([]);
  const priorFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ok: true, json: async () => []});
  try {
    render(<App />);
    expect(await screen.findByText('Apply Filters to View Data')).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Analytics', exact: true})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Odds', exact: true})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Team Upload', exact: true})).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', {name: 'Quick Lookup', exact: true}).at(-1));
    expect(screen.getByRole('heading', {name: 'Quick Team Lookup'})).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', {name: 'Performance', exact: true}).at(-1));
    expect(screen.getByRole('heading', {name: 'Performance'})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Bet Analysis', exact: true})).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', {name: /Bet Recommendations/i}).at(-1));
    expect(screen.getByRole('heading', {name: /Bet Recommendations/i})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Fetch & Analyze New Bets'})).toBeEnabled();
    expect(screen.getByRole('button', {name: 'Save Recommendations'})).toBeDisabled();
    expect(screen.getByRole('button', {name: /Generate PDF Report/i})).toBeDisabled();
  } finally {
    useAppState.mockImplementation(actual);
    global.fetch = priorFetch;
  }
});

test('restores the old Bet Analysis tab selection as Bet Recommendations', () => {
  expect(resolveActiveTab('betAnalysis')).toBe('recommendations');
});
