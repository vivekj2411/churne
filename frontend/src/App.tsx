import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { Landing } from './pages/Landing'
import { Dashboard } from './pages/Dashboard'
import { Customers } from './pages/Customers'
import { CustomerProfile } from './pages/CustomerProfile'
import { Universe } from './pages/Universe'
import { Simulator } from './pages/Simulator'
import { Recommendations } from './pages/Recommendations'
import { ROI } from './pages/ROI'
import { Explainability } from './pages/Explainability'
import { ModelHealth } from './pages/ModelHealth'
import { Feedback } from './pages/Feedback'
import { Settings } from './pages/Settings'
import { NotFound } from './pages/NotFound'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/app" element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="customers" element={<Customers />} />
        <Route path="customers/:customerId" element={<CustomerProfile />} />
        <Route path="universe" element={<Universe />} />
        <Route path="simulator" element={<Simulator />} />
        <Route path="recommendations" element={<Recommendations />} />
        <Route path="roi" element={<ROI />} />
        <Route path="explainability" element={<Explainability />} />
        <Route path="model-health" element={<ModelHealth />} />
        <Route path="feedback" element={<Feedback />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/dashboard" element={<Navigate to="/app" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
