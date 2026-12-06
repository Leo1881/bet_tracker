import { render } from '@testing-library/react';
import App from './App';
jest.mock('./utils/fetchSheetData',()=>({__esModule:true,default:jest.fn(()=>new Promise(()=>{})),fetchSheetData:jest.fn(()=>new Promise(()=>{})),fetchBlacklistedTeams:jest.fn(()=>new Promise(()=>{})),fetchTeamNotes:jest.fn(()=>new Promise(()=>{}))}));
test('renders initial loading skeleton',()=>{
 const {container}=render(<App />);
 expect(container.querySelector('.animate-pulse')).toBeInTheDocument();
});
