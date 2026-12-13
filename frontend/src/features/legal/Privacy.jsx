import React from 'react';
import PolicyReader from './PolicyReader';

const sections = [
  { id: 'overview', number: 1, title: "Privacy Overview", body: (
    <div className="section-content">
      <p>
        SchoolSphere is committed to protecting your privacy. We only collect information
        that helps us provide a better learning experience, and we never sell your personal data.
      </p>
      <div className="privacy-principles">
        <div className="principle-item">
          <div className="principle-text">
            <h4>Transparency</h4>
            <p>We tell you exactly what data we collect and why</p>
          </div>
        </div>
        <div className="principle-item">
          <div className="principle-text">
            <h4>Control</h4>
            <p>You decide what information to share and can change it anytime</p>
          </div>
        </div>
        <div className="principle-item">
          <div className="principle-text">
            <h4>Security</h4>
            <p>Your data is protected with industry-standard security measures</p>
          </div>
        </div>
        <div className="principle-item">
          <div className="principle-text">
            <h4>Minimization</h4>
            <p>We only collect data that's necessary for our services</p>
          </div>
        </div>
      </div>
      <div className="highlight-box">
        <p><strong>Simple Promise:</strong> We treat your data the way we'd want our own data treated - with respect and care.</p>
      </div>
    </div>
  ) },
  { id: 'information-collected', number: 2, title: "What Information We Collect", body: (
    <div className="section-content">
      <h3>Information You Give Us</h3>
      <div className="data-categories">
        <div className="data-category">
          <h4> Account Information</h4>
          <ul>
            <li>Name and email address</li>
            <li>Date of birth and gender (for age-appropriate content)</li>
            <li>Mobile number (optional, for account security)</li>
            <li>Profile picture (optional)</li>
          </ul>
        </div>
        <div className="data-category">
          <h4> Quiz Activity</h4>
          <ul>
            <li>Your quiz answers and scores</li>
            <li>Time spent on quizzes and learning progress</li>
            <li>Achievement badges and leaderboard rankings</li>
            <li>Custom quizzes you create</li>
          </ul>
        </div>
        <div className="data-category">
          <h4> Communications</h4>
          <ul>
            <li>Messages you send to our support team</li>
            <li>Feedback and comments you provide</li>
            <li>Social interactions within the app</li>
          </ul>
        </div>
      </div>
      <h3>Information We Automatically Collect</h3>
      <div className="auto-collect-grid">
        <div className="auto-collect-item">
          <div>
            <strong>Device Information</strong>
            <p>Device type, operating system, and app version to ensure compatibility</p>
          </div>
        </div>
        <div className="auto-collect-item">
          <div>
            <strong>Usage Analytics</strong>
            <p>How you use the app to improve features and fix problems</p>
          </div>
        </div>
        <div className="auto-collect-item">
          <div>
            <strong>Location Data</strong>
            <p>General location (city/country) for localized content and compliance</p>
          </div>
        </div>
      </div>
      <h3>Information from Other Sources</h3>
      <p>
        If you sign up using Google or Facebook, we receive basic profile information
        like your name and email. You control what information these services share with us.
      </p>
    </div>
  ) },
  { id: 'how-we-use', number: 3, title: "How We Use Your Information", body: (
    <div className="section-content">
      <div className="usage-grid">
        <div className="usage-card">
          <h4>Provide Our Service</h4>
          <ul>
            <li>Create and manage your account</li>
            <li>Deliver personalized quiz content</li>
            <li>Track your learning progress</li>
            <li>Calculate scores and maintain leaderboards</li>
          </ul>
        </div>
        <div className="usage-card">
          <h4>Communicate With You</h4>
          <ul>
            <li>Send account verification emails</li>
            <li>Notify you of achievements and results</li>
            <li>Provide customer support</li>
            <li>Share important service updates</li>
          </ul>
        </div>
        <div className="usage-card">
          <h4>Improve Our Service</h4>
          <ul>
            <li>Analyze how the app is used</li>
            <li>Fix bugs and technical issues</li>
            <li>Develop new features</li>
            <li>Personalize your experience</li>
          </ul>
        </div>
        <div className="usage-card">
          <h4>Keep Everyone Safe</h4>
          <ul>
            <li>Prevent fraud and abuse</li>
            <li>Enforce our community guidelines</li>
            <li>Comply with legal requirements</li>
            <li>Protect user safety and security</li>
          </ul>
        </div>
      </div>
      <h3>Marketing Communications</h3>
      <p>
        We'll only send you promotional emails if you opt in. You can unsubscribe anytime
        using the link in our emails or through your account settings.
      </p>
    </div>
  ) },
  { id: 'sharing-security', number: 4, title: "Data Sharing & Security", body: (
    <div className="section-content">
      <div className="no-sell-banner">
        <h3>We Never Sell Your Data</h3>
        <p>Your personal information is not for sale. We don't sell, rent, or trade your data to third parties for marketing purposes.</p>
      </div>
      <h3>When We Share Information</h3>
      <div className="sharing-scenarios">
        <div className="sharing-item">
          <div>
            <strong>Trusted Service Providers</strong>
            <p>We work with carefully vetted companies that help us run our service (like cloud storage and email delivery). They're contractually required to protect your data.</p>
          </div>
        </div>
        <div className="sharing-item">
          <div>
            <strong>Legal Requirements</strong>
            <p>We may share data when required by law, to protect our users' safety, or to defend our rights.</p>
          </div>
        </div>
        <div className="sharing-item">
          <div>
            <strong>Public Features</strong>
            <p>Information you choose to share publicly (like leaderboard scores) is visible to other users. You control these settings.</p>
          </div>
        </div>
      </div>
      <h3>How We Protect Your Data</h3>
      <div className="security-measures">
        <div className="security-item">
          <div>
            <strong>Encryption</strong>
            <p>All data is encrypted when transmitted and stored</p>
          </div>
        </div>
        <div className="security-item">
          <div>
            <strong>Access Controls</strong>
            <p>Only authorized personnel can access your data</p>
          </div>
        </div>
        <div className="security-item">
          <div>
            <strong>Regular Audits</strong>
            <p>We regularly test and improve our security systems</p>
          </div>
        </div>
        <div className="security-item">
          <div>
            <strong>24/7 Monitoring</strong>
            <p>We monitor for suspicious activity around the clock</p>
          </div>
        </div>
      </div>
    </div>
  ) },
  { id: 'your-rights', number: 5, title: "Your Privacy Rights & Control", body: (
    <div className="section-content">
      <p>
        You have full control over your personal information. Here's what you can do:
      </p>
      <div className="rights-grid">
        <div className="right-card">
          <h4>Access Your Data</h4>
          <p>Request a copy of all personal data we have about you</p>
        </div>
        <div className="right-card">
          <h4>Update Information</h4>
          <p>Correct any inaccurate information in your account</p>
        </div>
        <div className="right-card">
          <h4>Delete Your Data</h4>
          <p>Request complete deletion of your account and data</p>
        </div>
        <div className="right-card">
          <h4>Export Your Data</h4>
          <p>Download your data in a portable format</p>
        </div>
        <div className="right-card">
          <h4>Restrict Processing</h4>
          <p>Limit how we use your personal information</p>
        </div>
        <div className="right-card">
          <h4>Object to Processing</h4>
          <p>Object to certain uses of your data</p>
        </div>
      </div>
      <h3>How to Exercise Your Rights</h3>
      <p>For a correction or a question about who can see a record, <a href="/contact">contact your school</a> through its usual office channel. Tell the office which record you mean and ask how to send any supporting details securely.</p>
    </div>
  ) },
  { id: 'data-retention', number: 6, title: "Data Retention & Children's Privacy", body: (
    <div className="section-content">
      <h3>How Long We Keep Your Data</h3>
      <div className="retention-summary">
        <div className="retention-item">
          <div>
            <strong>Account Information</strong>
            <p>Until you delete your account</p>
          </div>
        </div>
        <div className="retention-item">
          <div>
            <strong>Quiz Performance</strong>
            <p>3 years after your last activity</p>
          </div>
        </div>
        <div className="retention-item">
          <div>
            <strong>Usage Analytics</strong>
            <p>2 years for service improvement</p>
          </div>
        </div>
        <div className="retention-item">
          <div>
            <strong>Support Messages</strong>
            <p>3 years for customer service</p>
          </div>
        </div>
      </div>
      <p>
        We automatically delete data that's no longer needed. Some data may be kept longer
        if required by law (like tax records).
      </p>
      <h3>Children's Privacy Protection</h3>
      <div className="children-protection">
        <div className="protection-card">
          <div>
            <strong>Age Requirement</strong>
            <p>Our service is for users 13 and older. For users under 18, we provide extra protections.</p>
          </div>
        </div>
        <div className="protection-card">
          <div>
            <strong>Parental Controls</strong>
            <p>Parents can request access to or deletion of their child's data by contacting us.</p>
          </div>
        </div>
        <div className="protection-card">
          <div>
            <strong>Educational Use</strong>
            <p>When used in schools, we work with educators to ensure appropriate protections.</p>
          </div>
        </div>
      </div>
    </div>
  ) },
  { id: 'cookies-tracking', number: 7, title: "Cookies & Tracking", body: (
    <div className="section-content">
      <h3>What Are Cookies?</h3>
      <p>
        Cookies are small files stored on your device that help us remember your preferences
        and provide a better experience. Think of them as a memory for our app.
      </p>
      <h3>Types of Cookies We Use</h3>
      <div className="cookie-types">
        <div className="cookie-type essential">
          <div className="cookie-header">
            <h4>Essential Cookies</h4>
            <span className="cookie-status">Required</span>
          </div>
          <p>Keep you logged in and make the app work properly</p>
        </div>
        <div className="cookie-type functional">
          <div className="cookie-header">
            <h4>Preference Cookies</h4>
            <span className="cookie-status">Optional</span>
          </div>
          <p>Remember your settings and preferences for a personalized experience</p>
        </div>
        <div className="cookie-type analytics">
          <div className="cookie-header">
            <h4>Analytics Cookies</h4>
            <span className="cookie-status">Optional</span>
          </div>
          <p>Help us understand how you use the app to make improvements</p>
        </div>
      </div>
      <h3>Managing Your Cookie Preferences</h3>
      <div className="cookie-controls">
        <div className="control-item">
          <div>
            <strong>In-App Settings</strong>
            <p>Control cookie preferences in your account settings</p>
          </div>
        </div>
        <div className="control-item">
          <div>
            <strong>Browser Settings</strong>
            <p>Most browsers let you block or delete cookies</p>
          </div>
        </div>
        <div className="control-item">
          <div>
            <strong>Opt-Out Tools</strong>
            <p>Use opt-out tools for specific tracking services</p>
          </div>
        </div>
      </div>
      <div className="cookie-note">
        <p>Note: Blocking essential cookies may affect how the app works, but you'll still be able to use core features.</p>
      </div>
    </div>
  ) },
  { id: 'contact-updates', number: 8, title: "Contact Us & Policy Updates", body: (
    <div className="section-content">
      <h3>School privacy contact</h3>
      <p>Ask your school office for the person who handles privacy requests. Use the <a href="/contact">school contact guide</a> if you are unsure who to ask.</p>
      <h3>Policy Updates</h3>
      <div className="update-process">
        <div className="update-step">
          <span className="step-number">1</span>
          <div>
            <strong>We'll Notify You</strong>
            <p>Important changes will be communicated via email and in-app notifications</p>
          </div>
        </div>
        <div className="update-step">
          <span className="step-number">2</span>
          <div>
            <strong>Review Period</strong>
            <p>You'll have 30 days to review any significant changes</p>
          </div>
        </div>
        <div className="update-step">
          <span className="step-number">3</span>
          <div>
            <strong>Your Choice</strong>
            <p>Continued use means acceptance, or you can delete your account</p>
          </div>
        </div>
      </div>
      <h3>Regulatory Authorities</h3>
      <p>
        If we can't resolve your privacy concerns, you can contact your local data protection
        authority. We're happy to provide contact information if needed.
      </p>
    </div>
  ) },
];

export default function Privacy() {
  return <PolicyReader kind="privacy" sections={sections}/>;
}
