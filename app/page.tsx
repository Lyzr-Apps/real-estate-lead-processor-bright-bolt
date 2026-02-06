'use client'

import { useState, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Slider } from '@/components/ui/slider'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Progress } from '@/components/ui/progress'
import { FiHome, FiMail, FiSettings, FiBarChart2, FiPhone, FiDollarSign, FiClock, FiSend, FiEdit2, FiArchive, FiFilter, FiTrendingUp, FiCheckCircle, FiAlertCircle, FiLoader, FiRefreshCw, FiMapPin, FiUser, FiCalendar } from 'react-icons/fi'

// Agent IDs
const AGENT_IDS = {
  EMAIL_SCRAPER: '6985c6e385ec6e96582ac326',
  LEAD_SCORING: '6985c6f8b3e1827904163ed0',
  FOLLOW_UP_DRAFTER: '6985c7104cec209cc47ec825',
  LEAD_PROCESSING_MANAGER: '6985c7308d83c3fa0d7acd11',
  EMAIL_SENDER: '6985c74cc7c010e8536dede0',
}

// TypeScript Interfaces from test responses
interface LeadData {
  name: string
  email: string
  phone: string
  property_interest: string
  budget: string
  timeline: string
  extraction_confidence?: string
}

interface ScoringResults {
  total_score: number
  budget_score: number
  timeline_score: number
  property_interest_score: number
  lead_quality: string
  priority_level: string
  recommended_action: string
  scoring_notes: string
}

interface FollowUpDraft {
  subject_line: string
  email_body: string
  tone: string
  call_to_action: string
  personalization_elements: string[]
  suggested_send_time: string
}

interface Lead {
  id: string
  leadData: LeadData
  scoringResults: ScoringResults
  followUpDraft: FollowUpDraft
  status: 'new' | 'processing' | 'scored' | 'contacted' | 'archived'
  createdAt: Date
  emailSent?: boolean
}

// Configuration interface
interface SystemConfig {
  agencyName: string
  budgetMin: number
  budgetMax: number
  timelineWeight: number
  emailTemplate: string
  brandColor: string
}

export default function Home() {
  const [activeScreen, setActiveScreen] = useState<'dashboard' | 'detail' | 'config' | 'analytics'>('dashboard')
  const [leads, setLeads] = useState<Lead[]>([])
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null)
  const [processing, setProcessing] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [filterScore, setFilterScore] = useState<string>('all')

  // New lead form
  const [newLeadInput, setNewLeadInput] = useState('')

  // Configuration state
  const [config, setConfig] = useState<SystemConfig>({
    agencyName: 'Prime Realty Group',
    budgetMin: 100000,
    budgetMax: 2000000,
    timelineWeight: 30,
    emailTemplate: 'Professional',
    brandColor: '#3B82F6',
  })

  // Edit mode for follow-up
  const [editingFollowUp, setEditingFollowUp] = useState(false)
  const [editedSubject, setEditedSubject] = useState('')
  const [editedBody, setEditedBody] = useState('')

  // Process new lead with Lead Processing Manager
  const processNewLead = async () => {
    if (!newLeadInput.trim()) {
      setStatusMessage('Please enter lead information')
      return
    }

    setProcessing(true)
    setStatusMessage('Processing lead with AI agents...')

    try {
      const result = await callAIAgent(newLeadInput, AGENT_IDS.LEAD_PROCESSING_MANAGER)

      if (result.success && result.response.status === 'success') {
        const leadProfile = result.response.result.lead_profile

        const newLead: Lead = {
          id: `lead-${Date.now()}`,
          leadData: leadProfile.extracted_data,
          scoringResults: leadProfile.scoring_results,
          followUpDraft: leadProfile.drafted_followup,
          status: 'scored',
          createdAt: new Date(),
          emailSent: false,
        }

        setLeads(prev => [newLead, ...prev])
        setSelectedLead(newLead)
        setActiveScreen('detail')
        setStatusMessage('Lead processed successfully!')
        setNewLeadInput('')
      } else {
        setStatusMessage(`Error: ${result.response.message || 'Failed to process lead'}`)
      }
    } catch (error) {
      setStatusMessage(`Error processing lead: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setProcessing(false)
    }
  }

  // Send follow-up email
  const sendFollowUpEmail = async (lead: Lead) => {
    setProcessing(true)
    setStatusMessage('Sending follow-up email...')

    const subject = editingFollowUp ? editedSubject : lead.followUpDraft.subject_line
    const body = editingFollowUp ? editedBody : lead.followUpDraft.email_body

    const message = `Send this approved follow-up email to ${lead.leadData.email} with subject '${subject}' and message: '${body}'`

    try {
      const result = await callAIAgent(message, AGENT_IDS.EMAIL_SENDER)

      if (result.success) {
        // Update lead status
        setLeads(prev => prev.map(l =>
          l.id === lead.id ? { ...l, status: 'contacted', emailSent: true } : l
        ))
        setSelectedLead(prev => prev ? { ...prev, status: 'contacted', emailSent: true } : null)
        setStatusMessage('Email sent successfully!' + (result.response.result.error_details ? ` (Note: ${result.response.result.error_details})` : ''))
        setEditingFollowUp(false)
      } else {
        setStatusMessage(`Email sending failed: ${result.response.message || 'Unknown error'}`)
      }
    } catch (error) {
      setStatusMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setProcessing(false)
    }
  }

  // Get score badge color
  const getScoreBadgeColor = (score: number) => {
    if (score >= 80) return 'bg-green-500 text-white'
    if (score >= 50) return 'bg-amber-500 text-white'
    return 'bg-red-500 text-white'
  }

  const getScoreLabel = (score: number) => {
    if (score >= 80) return 'Hot Lead'
    if (score >= 50) return 'Warm Lead'
    return 'Cold Lead'
  }

  // Filter leads
  const filteredLeads = leads.filter(lead => {
    const statusMatch = filterStatus === 'all' || lead.status === filterStatus
    const scoreMatch = filterScore === 'all' ||
      (filterScore === 'hot' && lead.scoringResults.total_score >= 80) ||
      (filterScore === 'warm' && lead.scoringResults.total_score >= 50 && lead.scoringResults.total_score < 80) ||
      (filterScore === 'cold' && lead.scoringResults.total_score < 50)

    return statusMatch && scoreMatch
  })

  // Analytics calculations
  const totalLeads = leads.length
  const hotLeads = leads.filter(l => l.scoringResults.total_score >= 80).length
  const warmLeads = leads.filter(l => l.scoringResults.total_score >= 50 && l.scoringResults.total_score < 80).length
  const coldLeads = leads.filter(l => l.scoringResults.total_score < 50).length
  const contactedLeads = leads.filter(l => l.status === 'contacted').length
  const conversionRate = totalLeads > 0 ? Math.round((contactedLeads / totalLeads) * 100) : 0

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-blue-700 rounded-lg flex items-center justify-center">
                <FiHome className="text-white text-xl" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Real Estate Lead Qualifier</h1>
                <p className="text-sm text-slate-600">{config.agencyName}</p>
              </div>
            </div>
            <nav className="flex space-x-2">
              <Button
                variant={activeScreen === 'dashboard' ? 'default' : 'ghost'}
                onClick={() => setActiveScreen('dashboard')}
                className="flex items-center space-x-2"
              >
                <FiHome className="text-base" />
                <span>Dashboard</span>
              </Button>
              <Button
                variant={activeScreen === 'analytics' ? 'default' : 'ghost'}
                onClick={() => setActiveScreen('analytics')}
                className="flex items-center space-x-2"
              >
                <FiBarChart2 className="text-base" />
                <span>Analytics</span>
              </Button>
              <Button
                variant={activeScreen === 'config' ? 'default' : 'ghost'}
                onClick={() => setActiveScreen('config')}
                className="flex items-center space-x-2"
              >
                <FiSettings className="text-base" />
                <span>Settings</span>
              </Button>
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Status Message */}
        {statusMessage && (
          <div className={`mb-6 p-4 rounded-lg flex items-center space-x-2 ${
            statusMessage.includes('Error') || statusMessage.includes('failed')
              ? 'bg-red-50 border border-red-200 text-red-800'
              : 'bg-blue-50 border border-blue-200 text-blue-800'
          }`}>
            {processing ? <FiLoader className="animate-spin" /> : <FiCheckCircle />}
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Dashboard Screen */}
        {activeScreen === 'dashboard' && (
          <div className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">Total Leads</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-slate-900">{totalLeads}</div>
                  <div className="flex items-center space-x-1 mt-1 text-xs text-slate-500">
                    <FiTrendingUp className="text-green-600" />
                    <span>All time</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">Hot Leads</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-green-600">{hotLeads}</div>
                  <div className="flex items-center space-x-1 mt-1 text-xs text-slate-500">
                    <span>Score 80+</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">Pending Follow-ups</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-amber-600">
                    {leads.filter(l => l.status === 'scored').length}
                  </div>
                  <div className="flex items-center space-x-1 mt-1 text-xs text-slate-500">
                    <FiMail />
                    <span>Ready to send</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">Conversion Rate</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-blue-600">{conversionRate}%</div>
                  <div className="flex items-center space-x-1 mt-1 text-xs text-slate-500">
                    <span>Contacted leads</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* New Lead Input */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <FiMail className="text-blue-600" />
                  <span>Process New Lead</span>
                </CardTitle>
                <CardDescription>
                  Enter lead information from email or inquiry form
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  placeholder="Example: Email from John Smith (john.smith@email.com, 555-1234) interested in a 3-bedroom house in downtown area. Budget around $500,000, wants to move within 2 months."
                  value={newLeadInput}
                  onChange={(e) => setNewLeadInput(e.target.value)}
                  rows={4}
                  className="resize-none"
                />
                <Button
                  onClick={processNewLead}
                  disabled={processing || !newLeadInput.trim()}
                  className="w-full sm:w-auto"
                >
                  {processing ? (
                    <>
                      <FiLoader className="mr-2 animate-spin" />
                      Processing with AI...
                    </>
                  ) : (
                    <>
                      <FiRefreshCw className="mr-2" />
                      Process Lead
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* Filters */}
            <div className="flex flex-wrap gap-4 items-center">
              <div className="flex items-center space-x-2">
                <FiFilter className="text-slate-600" />
                <Label>Filters:</Label>
              </div>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="scored">Scored</SelectItem>
                  <SelectItem value="contacted">Contacted</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectContent>
              </Select>

              <Select value={filterScore} onValueChange={setFilterScore}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Score" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Scores</SelectItem>
                  <SelectItem value="hot">Hot (80+)</SelectItem>
                  <SelectItem value="warm">Warm (50-79)</SelectItem>
                  <SelectItem value="cold">Cold (&lt;50)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Lead Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredLeads.length === 0 ? (
                <div className="col-span-full text-center py-12">
                  <FiMail className="mx-auto text-6xl text-slate-300 mb-4" />
                  <h3 className="text-xl font-semibold text-slate-600 mb-2">No leads yet</h3>
                  <p className="text-slate-500">Process your first lead using the form above</p>
                </div>
              ) : (
                filteredLeads.map((lead) => (
                  <Card key={lead.id} className="hover:shadow-lg transition-shadow cursor-pointer">
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <CardTitle className="flex items-center space-x-2 mb-1">
                            <FiUser className="text-slate-600" />
                            <span>{lead.leadData.name}</span>
                          </CardTitle>
                          <CardDescription className="flex items-center space-x-1 text-xs">
                            <FiMail className="text-xs" />
                            <span>{lead.leadData.email}</span>
                          </CardDescription>
                        </div>
                        <Badge className={getScoreBadgeColor(lead.scoringResults.total_score)}>
                          {lead.scoringResults.total_score}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-start space-x-2 text-sm">
                        <FiMapPin className="text-slate-500 mt-0.5 flex-shrink-0" />
                        <span className="text-slate-700">{lead.leadData.property_interest}</span>
                      </div>
                      <div className="flex items-center space-x-2 text-sm">
                        <FiDollarSign className="text-slate-500" />
                        <span className="text-slate-700">{lead.leadData.budget}</span>
                      </div>
                      <div className="flex items-center space-x-2 text-sm">
                        <FiClock className="text-slate-500" />
                        <span className="text-slate-700">{lead.leadData.timeline}</span>
                      </div>

                      <Separator />

                      <div className="flex items-center justify-between">
                        <Badge variant="outline" className={
                          lead.scoringResults.total_score >= 80 ? 'border-green-500 text-green-700' :
                          lead.scoringResults.total_score >= 50 ? 'border-amber-500 text-amber-700' :
                          'border-red-500 text-red-700'
                        }>
                          {getScoreLabel(lead.scoringResults.total_score)}
                        </Badge>
                        <Badge variant="secondary">
                          {lead.status === 'contacted' ? 'Contacted' :
                           lead.status === 'scored' ? 'Ready' :
                           lead.status === 'archived' ? 'Archived' : 'New'}
                        </Badge>
                      </div>

                      <div className="flex space-x-2 pt-2">
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => {
                            setSelectedLead(lead)
                            setEditedSubject(lead.followUpDraft.subject_line)
                            setEditedBody(lead.followUpDraft.email_body)
                            setActiveScreen('detail')
                          }}
                          className="flex-1"
                        >
                          View Details
                        </Button>
                        {lead.status !== 'contacted' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setLeads(prev => prev.map(l =>
                                l.id === lead.id ? { ...l, status: 'archived' } : l
                              ))
                            }}
                          >
                            <FiArchive />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>
        )}

        {/* Lead Detail Screen */}
        {activeScreen === 'detail' && selectedLead && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <Button variant="ghost" onClick={() => setActiveScreen('dashboard')}>
                ← Back to Dashboard
              </Button>
              <Badge className={getScoreBadgeColor(selectedLead.scoringResults.total_score)}>
                Score: {selectedLead.scoringResults.total_score}
              </Badge>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Lead Information */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <FiUser className="text-blue-600" />
                      <span>Lead Profile</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <Label className="text-xs text-slate-500">Name</Label>
                      <div className="text-lg font-semibold text-slate-900">{selectedLead.leadData.name}</div>
                    </div>
                    <div>
                      <Label className="text-xs text-slate-500">Email</Label>
                      <div className="flex items-center space-x-2">
                        <FiMail className="text-slate-600" />
                        <span className="text-slate-900">{selectedLead.leadData.email}</span>
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs text-slate-500">Phone</Label>
                      <div className="flex items-center space-x-2">
                        <FiPhone className="text-slate-600" />
                        <span className="text-slate-900">{selectedLead.leadData.phone}</span>
                      </div>
                    </div>
                    <Separator />
                    <div>
                      <Label className="text-xs text-slate-500">Property Interest</Label>
                      <div className="flex items-center space-x-2">
                        <FiMapPin className="text-slate-600" />
                        <span className="text-slate-900">{selectedLead.leadData.property_interest}</span>
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs text-slate-500">Budget</Label>
                      <div className="flex items-center space-x-2">
                        <FiDollarSign className="text-slate-600" />
                        <span className="text-slate-900">{selectedLead.leadData.budget}</span>
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs text-slate-500">Timeline</Label>
                      <div className="flex items-center space-x-2">
                        <FiClock className="text-slate-600" />
                        <span className="text-slate-900">{selectedLead.leadData.timeline}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Score Breakdown */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <FiBarChart2 className="text-blue-600" />
                      <span>Score Breakdown</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <div className="flex justify-between mb-2">
                        <Label className="text-sm">Budget Score</Label>
                        <span className="font-semibold">{selectedLead.scoringResults.budget_score}/40</span>
                      </div>
                      <Progress value={(selectedLead.scoringResults.budget_score / 40) * 100} className="h-2" />
                    </div>
                    <div>
                      <div className="flex justify-between mb-2">
                        <Label className="text-sm">Timeline Score</Label>
                        <span className="font-semibold">{selectedLead.scoringResults.timeline_score}/30</span>
                      </div>
                      <Progress value={(selectedLead.scoringResults.timeline_score / 30) * 100} className="h-2" />
                    </div>
                    <div>
                      <div className="flex justify-between mb-2">
                        <Label className="text-sm">Property Match Score</Label>
                        <span className="font-semibold">{selectedLead.scoringResults.property_interest_score}/30</span>
                      </div>
                      <Progress value={(selectedLead.scoringResults.property_interest_score / 30) * 100} className="h-2" />
                    </div>
                    <Separator />
                    <div>
                      <Label className="text-sm text-slate-500 mb-2 block">Lead Quality</Label>
                      <Badge className={getScoreBadgeColor(selectedLead.scoringResults.total_score) + ' text-lg px-4 py-1'}>
                        {selectedLead.scoringResults.lead_quality}
                      </Badge>
                    </div>
                    <div>
                      <Label className="text-sm text-slate-500 mb-2 block">Priority Level</Label>
                      <Badge variant="outline" className="border-blue-500 text-blue-700">
                        {selectedLead.scoringResults.priority_level}
                      </Badge>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-lg">
                      <Label className="text-xs text-slate-500 mb-2 block">Recommended Action</Label>
                      <p className="text-sm text-slate-900">{selectedLead.scoringResults.recommended_action}</p>
                    </div>
                    <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                      <Label className="text-xs text-blue-700 mb-2 block">Scoring Notes</Label>
                      <p className="text-sm text-slate-700">{selectedLead.scoringResults.scoring_notes}</p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Email Preview */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center space-x-2">
                        <FiMail className="text-blue-600" />
                        <span>Follow-up Email Preview</span>
                      </CardTitle>
                      {!editingFollowUp && selectedLead.status !== 'contacted' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingFollowUp(true)}
                        >
                          <FiEdit2 className="mr-2" />
                          Edit
                        </Button>
                      )}
                    </div>
                    {selectedLead.emailSent && (
                      <div className="mt-2 flex items-center space-x-2 text-sm text-green-700 bg-green-50 px-3 py-2 rounded">
                        <FiCheckCircle />
                        <span>Email sent successfully</span>
                      </div>
                    )}
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {editingFollowUp ? (
                      <>
                        <div>
                          <Label>Subject Line</Label>
                          <Input
                            value={editedSubject}
                            onChange={(e) => setEditedSubject(e.target.value)}
                            className="mt-2"
                          />
                        </div>
                        <div>
                          <Label>Email Body</Label>
                          <Textarea
                            value={editedBody}
                            onChange={(e) => setEditedBody(e.target.value)}
                            rows={15}
                            className="mt-2 resize-none font-mono text-sm"
                          />
                        </div>
                        <div className="flex space-x-2">
                          <Button
                            onClick={() => setEditingFollowUp(false)}
                            variant="outline"
                            className="flex-1"
                          >
                            Cancel
                          </Button>
                          <Button
                            onClick={() => {
                              setSelectedLead(prev => prev ? {
                                ...prev,
                                followUpDraft: {
                                  ...prev.followUpDraft,
                                  subject_line: editedSubject,
                                  email_body: editedBody
                                }
                              } : null)
                              setEditingFollowUp(false)
                            }}
                            className="flex-1"
                          >
                            Save Changes
                          </Button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <Label className="text-xs text-slate-500">To:</Label>
                          <div className="text-sm text-slate-900 mt-1">{selectedLead.leadData.email}</div>
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500">Subject:</Label>
                          <div className="text-sm font-semibold text-slate-900 mt-1">
                            {selectedLead.followUpDraft.subject_line}
                          </div>
                        </div>
                        <Separator />
                        <div>
                          <Label className="text-xs text-slate-500 mb-2 block">Message:</Label>
                          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 whitespace-pre-wrap text-sm text-slate-900 max-h-96 overflow-y-auto">
                            {selectedLead.followUpDraft.email_body}
                          </div>
                        </div>
                        <Separator />
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <Label className="text-xs text-slate-500">Tone</Label>
                            <Badge variant="outline" className="mt-1">
                              {selectedLead.followUpDraft.tone}
                            </Badge>
                          </div>
                          <div>
                            <Label className="text-xs text-slate-500">Suggested Send Time</Label>
                            <div className="flex items-center space-x-1 mt-1">
                              <FiCalendar className="text-slate-500" />
                              <span className="text-slate-900">{selectedLead.followUpDraft.suggested_send_time}</span>
                            </div>
                          </div>
                        </div>
                        <div>
                          <Label className="text-xs text-slate-500 mb-2 block">Personalization Elements</Label>
                          <div className="flex flex-wrap gap-2">
                            {selectedLead.followUpDraft.personalization_elements.map((element, idx) => (
                              <Badge key={idx} variant="secondary" className="text-xs">
                                {element}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>

                {/* Action Buttons */}
                {!editingFollowUp && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Actions</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {selectedLead.status !== 'contacted' ? (
                        <>
                          <Button
                            className="w-full"
                            onClick={() => sendFollowUpEmail(selectedLead)}
                            disabled={processing}
                          >
                            {processing ? (
                              <>
                                <FiLoader className="mr-2 animate-spin" />
                                Sending...
                              </>
                            ) : (
                              <>
                                <FiSend className="mr-2" />
                                Approve & Send Email
                              </>
                            )}
                          </Button>
                          <Button
                            variant="outline"
                            className="w-full"
                            onClick={() => {
                              setLeads(prev => prev.map(l =>
                                l.id === selectedLead.id ? { ...l, status: 'contacted' } : l
                              ))
                              setSelectedLead(prev => prev ? { ...prev, status: 'contacted' } : null)
                            }}
                          >
                            <FiCheckCircle className="mr-2" />
                            Mark as Contacted
                          </Button>
                        </>
                      ) : (
                        <div className="text-center py-4 bg-green-50 rounded-lg border border-green-200">
                          <FiCheckCircle className="mx-auto text-3xl text-green-600 mb-2" />
                          <p className="text-sm font-semibold text-green-800">Lead Contacted</p>
                          <p className="text-xs text-green-600 mt-1">Follow-up email has been sent</p>
                        </div>
                      )}
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => {
                          setLeads(prev => prev.map(l =>
                            l.id === selectedLead.id ? { ...l, status: 'archived' } : l
                          ))
                          setActiveScreen('dashboard')
                        }}
                      >
                        <FiArchive className="mr-2" />
                        Archive Lead
                      </Button>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Configuration Screen */}
        {activeScreen === 'config' && (
          <div className="max-w-4xl mx-auto">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <FiSettings className="text-blue-600" />
                  <span>System Configuration</span>
                </CardTitle>
                <CardDescription>
                  Customize scoring rules, email templates, and branding
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Tabs defaultValue="scoring" className="w-full">
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="scoring">Scoring Rules</TabsTrigger>
                    <TabsTrigger value="templates">Email Templates</TabsTrigger>
                    <TabsTrigger value="branding">Branding</TabsTrigger>
                  </TabsList>

                  <TabsContent value="scoring" className="space-y-6 mt-6">
                    <div>
                      <Label className="text-base font-semibold mb-4 block">Budget Thresholds</Label>
                      <div className="space-y-4">
                        <div>
                          <div className="flex justify-between mb-2">
                            <Label>Minimum Budget</Label>
                            <span className="font-semibold text-slate-900">
                              ${config.budgetMin.toLocaleString()}
                            </span>
                          </div>
                          <Slider
                            value={[config.budgetMin]}
                            onValueChange={(value) => setConfig(prev => ({ ...prev, budgetMin: value[0] }))}
                            min={50000}
                            max={500000}
                            step={25000}
                            className="w-full"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between mb-2">
                            <Label>Maximum Budget</Label>
                            <span className="font-semibold text-slate-900">
                              ${config.budgetMax.toLocaleString()}
                            </span>
                          </div>
                          <Slider
                            value={[config.budgetMax]}
                            onValueChange={(value) => setConfig(prev => ({ ...prev, budgetMax: value[0] }))}
                            min={500000}
                            max={5000000}
                            step={100000}
                            className="w-full"
                          />
                        </div>
                      </div>
                    </div>

                    <Separator />

                    <div>
                      <Label className="text-base font-semibold mb-4 block">Score Weights</Label>
                      <div className="space-y-4">
                        <div>
                          <div className="flex justify-between mb-2">
                            <Label>Timeline Weight</Label>
                            <span className="font-semibold text-slate-900">{config.timelineWeight}/100</span>
                          </div>
                          <Slider
                            value={[config.timelineWeight]}
                            onValueChange={(value) => setConfig(prev => ({ ...prev, timelineWeight: value[0] }))}
                            min={0}
                            max={50}
                            step={5}
                            className="w-full"
                          />
                          <p className="text-xs text-slate-500 mt-2">
                            How much weight to give to the buyer's timeline urgency
                          </p>
                        </div>
                      </div>
                    </div>

                    <Separator />

                    <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                      <h4 className="font-semibold text-blue-900 mb-2">Lead Quality Ranges</h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700">Hot Lead:</span>
                          <Badge className="bg-green-500 text-white">80-100 points</Badge>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700">Warm Lead:</span>
                          <Badge className="bg-amber-500 text-white">50-79 points</Badge>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700">Cold Lead:</span>
                          <Badge className="bg-red-500 text-white">0-49 points</Badge>
                        </div>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="templates" className="space-y-6 mt-6">
                    <div>
                      <Label className="text-base font-semibold mb-4 block">Email Template Style</Label>
                      <Select value={config.emailTemplate} onValueChange={(value) => setConfig(prev => ({ ...prev, emailTemplate: value }))}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Professional">Professional</SelectItem>
                          <SelectItem value="Friendly">Friendly</SelectItem>
                          <SelectItem value="Enthusiastic">Enthusiastic</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <Separator />

                    <div>
                      <Label className="text-base font-semibold mb-4 block">Available Merge Tags</Label>
                      <div className="grid grid-cols-2 gap-3">
                        {['{name}', '{property}', '{budget}', '{timeline}', '{email}', '{phone}'].map(tag => (
                          <div key={tag} className="flex items-center space-x-2 p-3 bg-slate-50 rounded border border-slate-200">
                            <code className="text-sm font-mono text-blue-600">{tag}</code>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-amber-50 p-4 rounded-lg border border-amber-200">
                      <div className="flex items-start space-x-2">
                        <FiAlertCircle className="text-amber-600 mt-0.5" />
                        <div>
                          <h4 className="font-semibold text-amber-900 mb-1">AI-Powered Emails</h4>
                          <p className="text-sm text-amber-800">
                            Email content is automatically generated by the Follow-up Drafter Agent based on lead details and your configuration. Each email is personalized and contextual.
                          </p>
                        </div>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="branding" className="space-y-6 mt-6">
                    <div>
                      <Label>Agency Name</Label>
                      <Input
                        value={config.agencyName}
                        onChange={(e) => setConfig(prev => ({ ...prev, agencyName: e.target.value }))}
                        className="mt-2"
                      />
                    </div>

                    <div>
                      <Label>Brand Color</Label>
                      <div className="flex items-center space-x-4 mt-2">
                        <Input
                          type="color"
                          value={config.brandColor}
                          onChange={(e) => setConfig(prev => ({ ...prev, brandColor: e.target.value }))}
                          className="w-20 h-10"
                        />
                        <Input
                          value={config.brandColor}
                          onChange={(e) => setConfig(prev => ({ ...prev, brandColor: e.target.value }))}
                          className="flex-1"
                        />
                      </div>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                      <h4 className="font-semibold text-slate-900 mb-2">Preview</h4>
                      <div className="flex items-center space-x-3">
                        <div
                          className="w-10 h-10 rounded-lg flex items-center justify-center"
                          style={{ background: `linear-gradient(to bottom right, ${config.brandColor}, ${config.brandColor}dd)` }}
                        >
                          <FiHome className="text-white text-xl" />
                        </div>
                        <div>
                          <div className="text-lg font-bold text-slate-900">Real Estate Lead Qualifier</div>
                          <div className="text-sm text-slate-600">{config.agencyName}</div>
                        </div>
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Analytics Screen */}
        {activeScreen === 'analytics' && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <FiBarChart2 className="text-blue-600" />
                  <span>Lead Funnel Analytics</span>
                </CardTitle>
                <CardDescription>Track lead progression and conversion metrics</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {/* Funnel Visualization */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <div className="text-sm text-blue-700 font-medium mb-1">Captured</div>
                      <div className="text-3xl font-bold text-blue-900">{totalLeads}</div>
                      <Progress value={100} className="mt-2 h-2" />
                    </div>
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                      <div className="text-sm text-green-700 font-medium mb-1">Scored</div>
                      <div className="text-3xl font-bold text-green-900">{totalLeads}</div>
                      <Progress value={totalLeads > 0 ? 100 : 0} className="mt-2 h-2" />
                    </div>
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                      <div className="text-sm text-amber-700 font-medium mb-1">Contacted</div>
                      <div className="text-3xl font-bold text-amber-900">{contactedLeads}</div>
                      <Progress value={totalLeads > 0 ? (contactedLeads / totalLeads) * 100 : 0} className="mt-2 h-2" />
                    </div>
                    <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                      <div className="text-sm text-purple-700 font-medium mb-1">Converted</div>
                      <div className="text-3xl font-bold text-purple-900">0</div>
                      <Progress value={0} className="mt-2 h-2" />
                    </div>
                  </div>

                  <Separator />

                  {/* Score Distribution */}
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900 mb-4">Score Distribution</h3>
                    <div className="space-y-4">
                      <div>
                        <div className="flex justify-between mb-2">
                          <div className="flex items-center space-x-2">
                            <div className="w-4 h-4 bg-green-500 rounded"></div>
                            <Label>Hot Leads (80+)</Label>
                          </div>
                          <span className="font-semibold text-slate-900">{hotLeads}</span>
                        </div>
                        <Progress value={totalLeads > 0 ? (hotLeads / totalLeads) * 100 : 0} className="h-3 bg-slate-200" />
                      </div>
                      <div>
                        <div className="flex justify-between mb-2">
                          <div className="flex items-center space-x-2">
                            <div className="w-4 h-4 bg-amber-500 rounded"></div>
                            <Label>Warm Leads (50-79)</Label>
                          </div>
                          <span className="font-semibold text-slate-900">{warmLeads}</span>
                        </div>
                        <Progress value={totalLeads > 0 ? (warmLeads / totalLeads) * 100 : 0} className="h-3 bg-slate-200" />
                      </div>
                      <div>
                        <div className="flex justify-between mb-2">
                          <div className="flex items-center space-x-2">
                            <div className="w-4 h-4 bg-red-500 rounded"></div>
                            <Label>Cold Leads (&lt;50)</Label>
                          </div>
                          <span className="font-semibold text-slate-900">{coldLeads}</span>
                        </div>
                        <Progress value={totalLeads > 0 ? (coldLeads / totalLeads) * 100 : 0} className="h-3 bg-slate-200" />
                      </div>
                    </div>
                  </div>

                  <Separator />

                  {/* Response Metrics */}
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900 mb-4">Response Metrics</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-medium text-slate-600">Follow-ups Sent</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="text-2xl font-bold text-slate-900">{contactedLeads}</div>
                          <p className="text-xs text-slate-500 mt-1">Total emails sent</p>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-medium text-slate-600">Response Rate</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="text-2xl font-bold text-slate-900">0%</div>
                          <p className="text-xs text-slate-500 mt-1">Leads that replied</p>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-medium text-slate-600">Avg. Response Time</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="text-2xl font-bold text-slate-900">N/A</div>
                          <p className="text-xs text-slate-500 mt-1">Time to first reply</p>
                        </CardContent>
                      </Card>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Leads Table */}
            <Card>
              <CardHeader>
                <CardTitle>All Leads</CardTitle>
                <CardDescription>Detailed view of all captured leads</CardDescription>
              </CardHeader>
              <CardContent>
                {leads.length === 0 ? (
                  <div className="text-center py-8 text-slate-500">
                    No leads to display
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-slate-200">
                          <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Name</th>
                          <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Property</th>
                          <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Budget</th>
                          <th className="text-center py-3 px-4 text-sm font-semibold text-slate-700">Score</th>
                          <th className="text-center py-3 px-4 text-sm font-semibold text-slate-700">Quality</th>
                          <th className="text-center py-3 px-4 text-sm font-semibold text-slate-700">Status</th>
                          <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {leads.map((lead) => (
                          <tr key={lead.id} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="py-3 px-4 text-sm text-slate-900">{lead.leadData.name}</td>
                            <td className="py-3 px-4 text-sm text-slate-700">{lead.leadData.property_interest}</td>
                            <td className="py-3 px-4 text-sm text-slate-700">{lead.leadData.budget}</td>
                            <td className="py-3 px-4 text-center">
                              <Badge className={getScoreBadgeColor(lead.scoringResults.total_score)}>
                                {lead.scoringResults.total_score}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <Badge variant="outline" className={
                                lead.scoringResults.total_score >= 80 ? 'border-green-500 text-green-700' :
                                lead.scoringResults.total_score >= 50 ? 'border-amber-500 text-amber-700' :
                                'border-red-500 text-red-700'
                              }>
                                {getScoreLabel(lead.scoringResults.total_score)}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <Badge variant="secondary">
                                {lead.status}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-sm text-slate-700">
                              {lead.createdAt.toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  )
}
