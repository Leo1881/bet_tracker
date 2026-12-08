import { fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { fetchSheetData, fetchBlacklistedTeams, fetchTeamNotes } from './utils/fetchSheetData';

jest.mock('./utils/fetchSheetData', () => ({
  __esModule: true,
  default: jest.fn(),
  fetchSheetData: jest.fn(),
  fetchBlacklistedTeams: jest.fn(),
  fetchTeamNotes: jest.fn(),
}));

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
