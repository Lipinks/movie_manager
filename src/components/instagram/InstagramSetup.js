import { useState } from 'react';
import CopyButton from '../common/CopyButton';
import Icon from '../common/Icon';
import Modal from '../common/Modal';
import PasteInput from '../common/PasteInput';
import * as instagramAuth from '../../services/instagramAuth';
import * as instagramService from '../../services/instagramService';

/**
 * The one-time preparation for the Instagram login, which only the owner of
 * the account can do: making a Meta app and entering its id.
 *
 * @param {Function} onSaved  called once the id is stored
 * @param {Function} onClose
 */
const InstagramSetup = ({ onSaved, onClose }) => {
  const [appId, setAppId] = useState(instagramService.getAppId);
  const [error, setError] = useState('');
  const address = instagramAuth.returnAddress();

  const handleSubmit = (event) => {
    event.preventDefault();
    const refusal = instagramService.saveAppId(appId);
    setError(refusal || '');
    if (!refusal) onSaved();
  };

  return (
    <Modal
      title="Set up the Instagram login"
      className="ig-setup"
      onClose={onClose}
      error={error}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" form="ig-setup-form" className="btn btn--primary">Save and log in</button>
        </>
      }
    >
      <p className="ig-setup-intro">
        Instagram only lets a site read posts through an app you own. Making one is free and only needed once, but you
        need a Facebook account.
      </p>

      <ol className="ig-steps">
        <li>
          On{' '}
          <a href="https://developers.facebook.com/apps/" target="_blank" rel="noopener noreferrer">
            Meta for Developers
            <Icon name="external-link" size={12} />
          </a>
          , press <b>Create App</b>. Choose <b>Other</b>, then <b>Business</b>, and give it any name.
        </li>
        <li>
          Add two products to the app: <b>Instagram</b>, with “API setup with Facebook login”, and{' '}
          <b>Facebook Login for Business</b>.
        </li>
        <li>
          In <b>Facebook Login for Business → Settings</b>, add this address to “Valid OAuth Redirect URIs” and save:
          <span className="ig-address">
            <code>{address}</code>
            <CopyButton text={address} label="address" />
          </span>
        </li>
        <li>
          Paste the <b>App ID</b> from the top of the app’s page. The App secret isn’t needed.
          <form id="ig-setup-form" onSubmit={handleSubmit}>
            <PasteInput
              what="the App ID"
              className="input"
              inputMode="numeric"
              placeholder="1234567890123456"
              aria-label="App ID"
              aria-invalid={Boolean(error)}
              autoComplete="off"
              value={appId}
              onChange={(event) => {
                setAppId(event.target.value);
                setError('');
              }}
            />
          </form>
        </li>
      </ol>

      <p className="ig-setup-note">
        <Icon name="alert-triangle" size={16} />
        <span>
          Instagram only shares the posts of Creator and Business accounts. Your own account has to be one too, linked
          to a Facebook Page: the login window helps with both. That makes an account public, so if yours is private,
          use a second one.
        </span>
      </p>
    </Modal>
  );
};

export default InstagramSetup;
