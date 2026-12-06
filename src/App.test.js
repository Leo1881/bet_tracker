import { render } from '@testing-library/react';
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
