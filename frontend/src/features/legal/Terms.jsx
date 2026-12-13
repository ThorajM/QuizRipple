import React from 'react';
import PolicyReader from './PolicyReader';

const sections = [
  { id: 'acceptance', number: 1, title: "Acceptance of Terms", body: (
    <div className="section-content">
      <p>
        By using SchoolSphere, you agree to these terms. If you don't agree with any part,
        please don't use our service. Your continued use means you accept any updates we make.
      </p>
      <div className="highlight-box">
        <p><strong>Simple Agreement:</strong> Using our app = agreeing to these terms. No complex legal processes needed.</p>
      </div>
    </div>
  ) },
  { id: 'user-accounts', number: 2, title: "User Accounts", body: (
    <div className="section-content">
      <h3>Creating Your Account</h3>
      <p>
        To unlock personalized features, create an account with accurate information.
        Keep your details up-to-date and your password secure.
      </p>
      <h3>Your Responsibilities</h3>
      <ul>
        <li><strong>Security:</strong> Use a strong, unique password and keep it private</li>
        <li><strong>Accuracy:</strong> Provide truthful information when signing up</li>
        <li><strong>Activity:</strong> You're responsible for everything done with your account</li>
        <li><strong>Age Requirement:</strong> Must be 13+ years old (parental consent required for 13-17)</li>
      </ul>
    </div>
  ) },
  { id: 'quiz-usage', number: 3, title: "Quiz Usage & Fair Play", body: (
    <div className="section-content">
      <h3>How to Use Quizzes Properly</h3>
      <p>
        Our quizzes are designed to be educational and fun. Play fairly and honestly
        to get the most out of your learning experience.
      </p>
      <div className="do-dont-grid">
        <div className="do-section">
          <h4> Do</h4>
          <ul>
            <li>Answer based on your own knowledge</li>
            <li>Respect time limits and quiz rules</li>
            <li>Use quizzes for learning and improvement</li>
            <li>Report any technical issues</li>
          </ul>
        </div>
        <div className="dont-section">
          <h4> Don't</h4>
          <ul>
            <li>Cheat or use external help (unless allowed)</li>
            <li>Share quiz content during active sessions</li>
            <li>Create multiple accounts for advantages</li>
            <li>Use automated tools or bots</li>
          </ul>
        </div>
      </div>
    </div>
  ) },
  { id: 'prohibited-activities', number: 4, title: "What's Not Allowed", body: (
    <div className="section-content">
      <p>
        To keep SchoolSphere safe and fair for everyone, certain activities are strictly prohibited:
      </p>
      <div className="prohibited-list">
        <div className="prohibited-item">
          <div>
            <strong>Hacking or System Abuse</strong>
            <p>Don't try to break our security or interfere with our service</p>
          </div>
        </div>
        <div className="prohibited-item">
          <div>
            <strong>Content Theft</strong>
            <p>Don't copy, distribute, or steal our quiz content</p>
          </div>
        </div>
        <div className="prohibited-item">
          <div>
            <strong>Impersonation</strong>
            <p>Don't pretend to be someone else or provide fake information</p>
          </div>
        </div>
        <div className="prohibited-item">
          <div>
            <strong>Spam or Harassment</strong>
            <p>Don't send unwanted messages or harass other users</p>
          </div>
        </div>
      </div>
    </div>
  ) },
  { id: 'intellectual-property', number: 5, title: "Our Content Protection", body: (
    <div className="section-content">
      <p>
        All SchoolSphere content (records, reports, designs, features) belongs to us.
        You can use our app for personal learning, but you can't copy or redistribute our content.
      </p>
      <div className="license-info">
        <h4>What You Can Do</h4>
        <ul>
          <li>Use our app for personal education and entertainment</li>
          <li>Share your quiz results and achievements</li>
          <li>Recommend SchoolSphere to other schools</li>
        </ul>
        <h4>What You Can't Do</h4>
        <ul>
          <li>Copy our quiz questions for commercial use</li>
          <li>Create competing apps using our content</li>
          <li>Remove our branding or copyright notices</li>
        </ul>
      </div>
    </div>
  ) },
  { id: 'privacy', number: 6, title: "Your Privacy & Data", body: (
    <div className="section-content">
      <p>
        We take your privacy seriously. Our Privacy Policy explains exactly what data we collect,
        how we use it, and how we protect it.
      </p>
      <div className="privacy-summary">
        <div className="data-item">
          <div>
            <strong>Account Info</strong>
            <p>Name, email, and preferences you provide</p>
          </div>
        </div>
        <div className="data-item">
          <div>
            <strong>Quiz Performance</strong>
            <p>Your scores, progress, and learning analytics</p>
          </div>
        </div>
        <div className="data-item">
          <div>
            <strong>Security</strong>
            <p>We use encryption and security measures to protect your data</p>
          </div>
        </div>
      </div>
      <p>
        <a href="/privacy" className="privacy-link">
          Read our full Privacy Policy
        </a>
      </p>
    </div>
  ) },
  { id: 'disclaimers', number: 7, title: "Important Disclaimers", body: (
    <div className="section-content">
      <p>
        SchoolSphere is designed for school operations. While we strive for accuracy,
        please note these important points:
      </p>
      <div className="disclaimer-grid">
        <div className="disclaimer-card">
          <h4>Educational Purpose</h4>
          <p>Our quizzes are for learning and fun, not professional certification or formal assessment.</p>
        </div>
        <div className="disclaimer-card">
          <h4>Service Availability</h4>
          <p>We aim for 99% uptime, but occasional maintenance or technical issues may occur.</p>
        </div>
        <div className="disclaimer-card">
          <h4>Results Accuracy</h4>
          <p>While we ensure quality content, quiz results should be used as learning indicators, not absolute measures.</p>
        </div>
      </div>
    </div>
  ) },
  { id: 'termination', number: 8, title: "Account Termination", body: (
    <div className="section-content">
      <h3>Your Rights</h3>
      <p>
        You can delete your account anytime through your profile settings.
        We'll remove your personal data according to our Privacy Policy.
      </p>
      <h3>Our Rights</h3>
      <p>
        We may suspend or terminate accounts that violate these terms, but we'll
        always try to resolve issues through communication first.
      </p>
      <div className="termination-process">
        <div className="process-step">
          <span className="step-number">1</span>
          <div>
            <strong>Warning</strong>
            <p>First violation gets a friendly warning</p>
          </div>
        </div>
        <div className="process-step">
          <span className="step-number">2</span>
          <div>
            <strong>Temporary Suspension</strong>
            <p>Repeated violations may result in temporary restrictions</p>
          </div>
        </div>
        <div className="process-step">
          <span className="step-number">3</span>
          <div>
            <strong>Account Termination</strong>
            <p>Serious or repeated violations may lead to permanent removal</p>
          </div>
        </div>
      </div>
    </div>
  ) },
  { id: 'contact', number: 9, title: "Need Help? Contact Us", body: (
    <div className="section-content">
      <p>For questions about these terms or your account, <a href="/contact">contact your school administrator</a>. For help with assessments, password resets or certificate checks, <a href="/help">browse common questions</a>.</p>
    </div>
  ) },
];

export default function Terms() {
  return <PolicyReader kind="terms" sections={sections}/>;
}
