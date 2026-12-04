import copy
import importlib.util
import io
import json
import os
from contextlib import redirect_stdout
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import urllib.error

spec = importlib.util.spec_from_file_location('live_refresh', Path(__file__).with_name('live-refresh.py'))
refresh = importlib.util.module_from_spec(spec)
spec.loader.exec_module(refresh)

OLD = '2026-10-15 11:20 ET'
STAMP = '2026-11-05 09:30 ET'


class RefreshStampTests(unittest.TestCase):
    def now(self):
        return refresh.dt.datetime(2026, 11, 5, 9, 30, tzinfo=refresh.ET)

    def owner(self):
        row = {
            'date': '2026-10-15',
            'followers': {'x': 4, 'instagram': None},
            'posts_published': 163,
            'notes': 348,
            'sources': 745,
            'companies': 9,
        }
        return {
            'meta': {'start': '2026-08-28', 'updated_et': OLD, 'errors': ['stale'], 'days_running': 48},
            'history': [dict(row, followers=dict(row['followers']))],
            'today': dict(row, followers=dict(row['followers'])),
        }

    def proof(self):
        return {
            'updated_et': OLD,
            'days_running': 48,
            'companies_studied': 9,
            'sources_collected': 745,
            'knowledge_notes': 348,
            'posts_published': 163,
            'audience_total': None,
            'history': [{'date': '2026-10-15', 'notes': 348, 'sources': 745, 'companies': 9, 'posts': 163}],
        }

    def apply(self, sources):
        owner, proof = self.owner(), self.proof()
        errors = refresh.refresh_owner(owner, self.now(), sources)
        refresh.refresh_proof(proof, owner, fresh=not errors)
        return errors, owner, proof

    def test_both_sources_move_the_stamp_and_clear_errors(self):
        errors, owner, proof = self.apply((('x', lambda: 9), ('postiz', lambda: 170)))
        self.assertEqual(errors, [])
        self.assertEqual(owner['meta']['updated_et'], STAMP)
        self.assertEqual(owner['meta']['errors'], [])
        self.assertEqual(owner['meta']['days_running'], 69)
        self.assertEqual(owner['history'][0]['date'], '2026-10-15')
        self.assertEqual(owner['history'][0]['followers']['x'], 4)
        self.assertEqual(owner['history'][0]['posts_published'], 163)
        self.assertEqual(owner['history'][1]['date'], '2026-11-05')
        self.assertEqual(owner['history'][1]['followers']['x'], 9)
        self.assertEqual(owner['history'][1]['posts_published'], 170)
        self.assertIsNot(owner['history'][0]['followers'], owner['history'][1]['followers'])
        self.assertEqual(proof['updated_et'], STAMP)
        self.assertEqual(proof['posts_published'], 170)
        self.assertEqual(proof['audience_total'], None)
        self.assertEqual(proof['companies_studied'], 9)
        self.assertEqual(proof['history'][0]['posts'], 163)
        self.assertEqual(proof['history'][1]['date'], '2026-11-05')
        self.assertEqual(proof['history'][1]['posts'], 170)

    def test_zero_counts_as_a_real_fetch(self):
        errors, owner, proof = self.apply((('x', lambda: 0), ('postiz', lambda: 0)))
        self.assertEqual(errors, [])
        self.assertEqual(owner['meta']['updated_et'], STAMP)
        self.assertEqual(owner['today']['followers']['x'], 0)
        self.assertEqual(owner['today']['posts_published'], 0)
        self.assertEqual(proof['updated_et'], STAMP)
        self.assertEqual(proof['posts_published'], 0)

    def test_partial_run_changes_only_errors(self):
        def boom():
            raise urllib.error.URLError('down')
        cases = [
            (('x', lambda: 9), ('postiz', lambda: None), ['postiz: skipped']),
            (('x', lambda: 9), ('postiz', boom), ['postiz: URLError']),
            (('x', lambda: None), ('postiz', lambda: None), ['postiz: skipped']),
            (('x', boom), ('postiz', boom), ['postiz: URLError']),
        ]
        for x_fn, post_fn, expect in cases:
            owner, proof = self.owner(), self.proof()
            before_owner, before_proof = copy.deepcopy(owner), copy.deepcopy(proof)
            errors = refresh.refresh_owner(owner, self.now(), (x_fn, post_fn))
            refresh.refresh_proof(proof, owner, fresh=not errors)
            self.assertEqual(errors, expect)
            before_owner['meta']['errors'] = expect
            self.assertEqual(owner, before_owner)
            self.assertEqual(proof, before_proof)
            self.assertEqual(owner['today']['followers']['x'], 4)
            self.assertEqual(owner['today']['posts_published'], 163)
            self.assertEqual(owner['history'][0]['followers']['x'], 4)
            self.assertEqual(owner['history'][0]['posts_published'], 163)
            self.assertEqual(owner['meta']['updated_et'], OLD)
            self.assertEqual(owner['meta']['days_running'], 48)
            self.assertEqual(proof['posts_published'], 163)
            self.assertEqual(proof['audience_total'], None)
            self.assertEqual(proof['days_running'], 48)
            self.assertEqual(proof['updated_et'], OLD)

    def test_missing_token_helpers_are_skips(self):
        owner, proof = self.owner(), self.proof()
        before_owner, before_proof = copy.deepcopy(owner), copy.deepcopy(proof)
        with patch.dict(os.environ, {'X_BEARER_TOKEN': '', 'POSTIZ_API_KEY': ''}):
            errors = refresh.refresh_owner(owner, self.now(), (
                ('x', refresh.x_followers),
                ('postiz', refresh.postiz_published),
            ))
            refresh.refresh_proof(proof, owner, fresh=not errors)
        self.assertEqual(errors, ['postiz: skipped'])
        self.assertEqual(owner['today']['followers']['x'], 4)
        self.assertNotEqual(owner['today']['followers']['x'], 0)
        before_owner['meta']['errors'] = errors
        self.assertEqual(owner, before_owner)
        self.assertEqual(proof, before_proof)

    def test_postiz_error_body_is_not_zero_posts(self):
        with patch.dict(os.environ, {'POSTIZ_API_KEY': 'k'}):
            for body in ({}, {'error': 'limited'}, {'posts': None}, {'posts': 'nope'}):
                with patch.object(refresh, 'get', return_value=body):
                    with self.assertRaises(ValueError):
                        refresh.postiz_published()
            with patch.object(refresh, 'get', return_value={'posts': []}):
                self.assertEqual(refresh.postiz_published(), 0)
            with patch.object(refresh, 'get', return_value={'posts': [{'state': 'PUBLISHED'}, {'status': 'draft'}]}):
                self.assertEqual(refresh.postiz_published(), 1)
        owner, proof = self.owner(), self.proof()
        before_owner, before_proof = copy.deepcopy(owner), copy.deepcopy(proof)
        with patch.dict(os.environ, {'X_BEARER_TOKEN': 't', 'POSTIZ_API_KEY': 'k'}):
            with patch.object(refresh, 'get', side_effect=[
                {'data': {'public_metrics': {'followers_count': 12}}},
                {},
            ]):
                errors = refresh.refresh_owner(owner, self.now(), (
                    ('x', refresh.x_followers),
                    ('postiz', refresh.postiz_published),
                ))
                refresh.refresh_proof(proof, owner, fresh=not errors)
        self.assertEqual(errors, ['postiz: ValueError'])
        before_owner['meta']['errors'] = errors
        self.assertEqual(owner, before_owner)
        self.assertEqual(proof, before_proof)
        self.assertEqual(owner['today']['followers']['x'], 4)
        self.assertEqual(proof['posts_published'], 163)
        self.assertEqual(proof['audience_total'], None)

    def _run_main(self, x_value, post_value):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        enc, proof_path = root / 'owner.enc.json', root / 'proof.json'
        enc.write_text('{}', encoding='utf-8')
        proof_path.write_text(json.dumps(self.proof()), encoding='utf-8')
        saved = {}

        def fake_encrypt(owner, pw, it=600000):
            saved['owner'] = owner
            saved['pw'] = pw
            return {'v': 1}

        env = dict(os.environ)
        env['LIVE_PASSWORD'] = 'secret'
        env['X_BEARER_TOKEN'] = ''
        env['POSTIZ_API_KEY'] = ''
        real = refresh.dt.datetime

        class Frozen(real):
            @classmethod
            def now(cls, tz=None):
                return real(2026, 11, 5, 9, 30, tzinfo=tz)

        with patch.dict(os.environ, env, clear=True), \
             patch.object(refresh, 'ENC', str(enc)), \
             patch.object(refresh, 'PROOF', str(proof_path)), \
             patch.object(refresh, 'decrypt', return_value=self.owner()), \
             patch.object(refresh, 'encrypt', side_effect=fake_encrypt), \
             patch.object(refresh, 'x_followers', return_value=x_value), \
             patch.object(refresh, 'postiz_published', return_value=post_value), \
             patch.object(refresh.dt, 'datetime', Frozen):
            refresh.main()
        return saved, json.loads(proof_path.read_text(encoding='utf-8')), json.loads(enc.read_text(encoding='utf-8'))

    def test_main_partial_failure_writes_nothing(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        enc, proof_path = root / 'owner.enc.json', root / 'proof.json'
        enc.write_text('{"untouched":true}', encoding='utf-8')
        proof_path.write_text(json.dumps(self.proof()), encoding='utf-8')
        enc_before, proof_before = enc.read_bytes(), proof_path.read_bytes()
        env = dict(os.environ)
        env['LIVE_PASSWORD'] = 'secret'
        log = io.StringIO()
        with patch.dict(os.environ, env, clear=True), \
             patch.object(refresh, 'ENC', str(enc)), \
             patch.object(refresh, 'PROOF', str(proof_path)), \
             patch.object(refresh, 'decrypt', return_value=self.owner()), \
             patch.object(refresh, 'encrypt') as encrypt, \
             patch.object(refresh, 'x_followers', return_value=9), \
             patch.object(refresh, 'postiz_published', return_value=None), \
             redirect_stdout(log), \
             self.assertRaises(SystemExit) as exit_info:
            refresh.main()
        self.assertEqual(exit_info.exception.code, 0)
        encrypt.assert_not_called()
        self.assertEqual(enc.read_bytes(), enc_before)
        self.assertEqual(proof_path.read_bytes(), proof_before)
        self.assertIn('::warning', log.getvalue())
        self.assertNotIn('::error', log.getvalue())
        self.assertIn('unchanged', log.getvalue())
        self.assertIn('postiz: skipped', log.getvalue())
        self.assertIn('POSTIZ_API_KEY', log.getvalue())
        self.assertNotIn('secret', log.getvalue())
        self.assertNotIn(STAMP, log.getvalue())

    def test_missing_x_token_lets_postiz_refresh_without_inventing_followers(self):
        owner, proof = self.owner(), self.proof()
        with patch.dict(os.environ, {'X_BEARER_TOKEN': '', 'POSTIZ_API_KEY': 'k'}):
            with patch.object(refresh, 'get', return_value={'posts': [{'state': 'PUBLISHED'}]}):
                errors = refresh.refresh_owner(owner, self.now(), (
                    ('x', refresh.x_followers),
                    ('postiz', refresh.postiz_published),
                ))
                refresh.refresh_proof(proof, owner, fresh=not errors)
        self.assertEqual(errors, [])
        self.assertIsNone(owner['today']['followers']['x'])
        self.assertNotEqual(owner['today']['followers']['x'], 0)
        self.assertIsNone(owner['today']['followers_total_known'])
        self.assertEqual(owner['today']['posts_published'], 1)
        self.assertEqual(owner['history'][0]['followers']['x'], 4)
        self.assertEqual(owner['history'][0]['posts_published'], 163)
        self.assertEqual(owner['meta']['source_status']['x'], 'unavailable')
        self.assertEqual(owner['meta']['source_status']['postiz'], 'ok')
        self.assertEqual(owner['meta']['updated_et'], STAMP)
        self.assertIsNone(proof['audience_total'])
        self.assertEqual(proof['posts_published'], 1)
        self.assertEqual(proof['updated_et'], STAMP)
        self.assertNotIn('followers', proof)
        self.assertNotIn('unavailable', json.dumps(proof))

    def test_rejected_x_token_is_unavailable_and_is_not_logged(self):
        token = 'super-secret-token'
        denied = urllib.error.HTTPError(
            'https://api.x.com/2/users/by/username/DTRTLab', 401, 'Unauthorized', None, None)
        owner, proof = self.owner(), self.proof()
        log = io.StringIO()
        with patch.dict(os.environ, {'X_BEARER_TOKEN': token, 'POSTIZ_API_KEY': 'k'}):
            with patch.object(refresh, 'get', side_effect=[denied, {'posts': [{'state': 'PUBLISHED'}]}]):
                with redirect_stdout(log):
                    errors = refresh.refresh_owner(owner, self.now(), (
                        ('x', refresh.x_followers),
                        ('postiz', refresh.postiz_published),
                    ))
                    refresh.refresh_proof(proof, owner, fresh=not errors)
        self.assertEqual(errors, [])
        self.assertIsNone(owner['today']['followers']['x'])
        self.assertNotEqual(owner['today']['followers']['x'], 0)
        self.assertEqual(owner['today']['posts_published'], 1)
        self.assertEqual(owner['meta']['source_status']['x'], 'unavailable')
        self.assertIsNone(proof['audience_total'])
        text = log.getvalue() + json.dumps(owner) + json.dumps(proof)
        self.assertNotIn(token, text)
        self.assertNotIn('Unauthorized', text)

    def test_x_http_timeout_and_bad_json_let_postiz_write(self):
        token = 'super-secret-token'
        secret_body = 'body-includes-' + token
        cases = [
            ('HTTPError', urllib.error.HTTPError(
                'https://api.x.com/2/users/by/username/DTRTLab', 500, secret_body, None, None)),
            ('TimeoutError', TimeoutError('timed out ' + token)),
            ('URLError', urllib.error.URLError(secret_body)),
            ('JSONDecodeError', json.JSONDecodeError(secret_body, 'doc', 0)),
            ('KeyError', {'data': {'note': secret_body}}),
        ]
        for type_name, failure in cases:
            owner, proof = self.owner(), self.proof()
            owner['today']['followers_total_known'] = 4
            owner['history'][0]['followers_total_known'] = 4
            proof['audience_total'] = 99
            log = io.StringIO()
            with patch.dict(os.environ, {'X_BEARER_TOKEN': token, 'POSTIZ_API_KEY': 'k'}):
                with patch.object(refresh, 'get', side_effect=[failure, {'posts': [{'state': 'PUBLISHED'}]}]):
                    with redirect_stdout(log):
                        errors = refresh.refresh_owner(owner, self.now(), (
                            ('x', refresh.x_followers),
                            ('postiz', refresh.postiz_published),
                        ))
                        refresh.refresh_proof(proof, owner, fresh=not errors)
            self.assertEqual(errors, [], type_name)
            self.assertIsNone(owner['today']['followers']['x'], type_name)
            self.assertNotEqual(owner['today']['followers']['x'], 0)
            self.assertIsNone(owner['today']['followers_total_known'], type_name)
            self.assertEqual(owner['history'][0]['date'], '2026-10-15')
            self.assertEqual(owner['history'][0]['followers']['x'], 4)
            self.assertEqual(owner['history'][0]['followers_total_known'], 4)
            self.assertIsNone(owner['history'][1]['followers']['x'])
            self.assertEqual(owner['today']['posts_published'], 1)
            self.assertEqual(owner['meta']['source_status']['x'], 'unavailable')
            self.assertEqual(owner['meta']['source_status']['postiz'], 'ok')
            self.assertEqual(owner['meta']['source_detail']['x'], type_name)
            self.assertEqual(owner['meta']['updated_et'], STAMP)
            self.assertIsNone(proof['audience_total'], type_name)
            self.assertNotEqual(proof['audience_total'], 99)
            self.assertEqual(proof['posts_published'], 1)
            self.assertEqual(proof['updated_et'], STAMP)
            saved = log.getvalue() + json.dumps(owner) + json.dumps(proof)
            self.assertNotIn(token, saved, type_name)
            self.assertNotIn(secret_body, saved, type_name)
            self.assertNotIn('api.x.com', saved, type_name)

        owner, proof = self.owner(), self.proof()
        proof['audience_total'] = 99
        denied = urllib.error.HTTPError(
            'https://api.x.com/2/users/by/username/DTRTLab', 500, secret_body, None, None)
        with patch.dict(os.environ, {'X_BEARER_TOKEN': token, 'POSTIZ_API_KEY': 'k'}):
            with patch.object(refresh, 'get', side_effect=[denied, {}]):
                errors = refresh.refresh_owner(owner, self.now(), (
                    ('x', refresh.x_followers),
                    ('postiz', refresh.postiz_published),
                ))
                refresh.refresh_proof(proof, owner, fresh=not errors)
        self.assertEqual(errors, ['postiz: ValueError'])
        self.assertEqual(owner['today']['followers']['x'], 4)
        self.assertEqual(owner['meta']['updated_et'], OLD)
        self.assertEqual(proof['audience_total'], 99)
        self.assertEqual(proof['updated_et'], OLD)
        self.assertNotIn(token, json.dumps(owner) + json.dumps(proof))

    def test_main_logs_x_failure_type_without_the_response(self):
        token = 'super-secret-token'
        secret_body = 'body-includes-' + token
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        enc, proof_path = root / 'owner.enc.json', root / 'proof.json'
        enc.write_text('{}', encoding='utf-8')
        proof = self.proof()
        proof['audience_total'] = 99
        proof_path.write_text(json.dumps(proof), encoding='utf-8')
        saved = {}

        def fake_encrypt(owner, pw, it=600000):
            saved['owner'] = owner
            return {'v': 1}

        env = dict(os.environ)
        env['LIVE_PASSWORD'] = 'secret'
        env['X_BEARER_TOKEN'] = token
        env['POSTIZ_API_KEY'] = 'k'
        real = refresh.dt.datetime

        class Frozen(real):
            @classmethod
            def now(cls, tz=None):
                return real(2026, 11, 5, 9, 30, tzinfo=tz)

        denied = urllib.error.HTTPError(
            'https://api.x.com/2/users/by/username/DTRTLab', 500, secret_body, None, None)
        log = io.StringIO()
        with patch.dict(os.environ, env, clear=True), \
             patch.object(refresh, 'ENC', str(enc)), \
             patch.object(refresh, 'PROOF', str(proof_path)), \
             patch.object(refresh, 'decrypt', return_value=self.owner()), \
             patch.object(refresh, 'encrypt', side_effect=fake_encrypt), \
             patch.object(refresh, 'get', side_effect=[denied, {'posts': [{'state': 'PUBLISHED'}]}]), \
             patch.object(refresh.dt, 'datetime', Frozen), \
             redirect_stdout(log):
            refresh.main()
        text = log.getvalue()
        written = json.loads(proof_path.read_text(encoding='utf-8'))
        self.assertIn('x: unavailable HTTPError', text)
        self.assertNotIn(token, text)
        self.assertNotIn(secret_body, text)
        self.assertNotIn('api.x.com', text)
        self.assertNotIn('secret', text)
        self.assertEqual(saved['owner']['meta']['source_status']['x'], 'unavailable')
        self.assertEqual(saved['owner']['meta']['source_detail']['x'], 'HTTPError')
        self.assertIsNone(saved['owner']['today']['followers']['x'])
        self.assertIsNone(written['audience_total'])
        self.assertEqual(written['posts_published'], 1)
        self.assertEqual(written['updated_et'], STAMP)

    def test_main_x_unavailable_still_writes_other_sources(self):
        token = 'super-secret-token'
        saved, proof, blob = None, None, None
        log = io.StringIO()
        with redirect_stdout(log):
            saved, proof, blob = self._run_main(None, 170)
        self.assertEqual(blob['v'], 1)
        self.assertEqual(saved['owner']['meta']['updated_et'], STAMP)
        self.assertEqual(saved['owner']['meta']['errors'], [])
        self.assertEqual(saved['owner']['meta']['source_status']['x'], 'unavailable')
        self.assertIsNone(saved['owner']['today']['followers']['x'])
        self.assertNotEqual(saved['owner']['today']['followers']['x'], 0)
        self.assertEqual(saved['owner']['history'][0]['followers']['x'], 4)
        self.assertEqual(saved['owner']['today']['posts_published'], 170)
        self.assertEqual(proof['updated_et'], STAMP)
        self.assertEqual(proof['posts_published'], 170)
        self.assertIsNone(proof['audience_total'])
        self.assertIn('x: unavailable', log.getvalue())
        self.assertNotIn(token, log.getvalue())
        self.assertNotIn('secret', log.getvalue())

    def test_main_full_success_writes_the_new_stamp(self):
        saved, proof, blob = self._run_main(9, 170)
        self.assertEqual(blob['v'], 1)
        self.assertEqual(saved['owner']['meta']['updated_et'], STAMP)
        self.assertEqual(saved['owner']['meta']['errors'], [])
        self.assertEqual(proof['updated_et'], STAMP)
        self.assertEqual(proof['posts_published'], 170)
        self.assertEqual(proof['history'][-1]['date'], '2026-11-05')
        self.assertEqual(proof['history'][-1]['posts'], 170)

    def test_main_without_password_writes_nothing(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        enc, proof_path = root / 'owner.enc.json', root / 'proof.json'
        proof_path.write_text(json.dumps(self.proof()), encoding='utf-8')
        env = dict(os.environ)
        env.pop('LIVE_PASSWORD', None)
        before = proof_path.read_text(encoding='utf-8')
        with patch.dict(os.environ, env, clear=True), \
             patch.object(refresh, 'ENC', str(enc)), \
             patch.object(refresh, 'PROOF', str(proof_path)):
            with self.assertRaises(KeyError):
                refresh.main()
        self.assertFalse(enc.exists())
        self.assertEqual(proof_path.read_text(encoding='utf-8'), before)


class PostizFailsLoudTests(unittest.TestCase):
    """Postiz is parked: a missing or rejected key must skip the write and exit 0, not page a failed run."""

    def _http_error(self, code, body=b'{"msg":"Invalid API key"}'):
        return urllib.error.HTTPError('https://api.postiz.com/public/v1/posts', code, 'x',
                                      {'Set-Cookie': 'should-not-leak'}, io.BytesIO(body))

    def _main_with_postiz_error(self, exc):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        enc, proof_path = root / 'owner.enc.json', root / 'proof.json'
        enc.write_text('{"untouched":true}', encoding='utf-8')
        proof_path.write_text('{"updated_et":"2026-11-22 09:22 ET"}', encoding='utf-8')
        before = (enc.read_bytes(), proof_path.read_bytes())
        owner = {'meta': {'start': '2026-10-01', 'updated_et': '2026-11-22 09:22 ET'},
                 'history': [{'date': '2026-11-22', 'followers': {'x': 9}}]}
        env = {'LIVE_PASSWORD': 'pw-not-printed', 'POSTIZ_API_KEY': 'key-not-printed', 'X_BEARER_TOKEN': ''}
        log = io.StringIO()

        def fake_get(url, headers):
            raise exc

        with patch.dict(os.environ, env, clear=True), \
             patch.object(refresh, 'ENC', str(enc)), \
             patch.object(refresh, 'PROOF', str(proof_path)), \
             patch.object(refresh, 'decrypt', return_value=owner), \
             patch.object(refresh, 'encrypt') as encrypt, \
             patch.object(refresh, 'get', side_effect=fake_get), \
             redirect_stdout(log), \
             self.assertRaises(SystemExit) as exit_info:
            refresh.main()
        encrypt.assert_not_called()
        self.assertEqual((enc.read_bytes(), proof_path.read_bytes()), before)
        return exit_info.exception.code, log.getvalue()

    def assert_no_secrets(self, out):
        for secret in ('pw-not-printed', 'key-not-printed', 'should-not-leak', 'Invalid API key'):
            self.assertNotIn(secret, out)

    def test_rejected_key_skips_cleanly_with_fix_instructions(self):
        code, out = self._main_with_postiz_error(self._http_error(401))
        self.assertEqual(code, 0)
        self.assertIn('::warning title=live-refresh skipped::postiz: HTTPError 401', out)
        self.assertNotIn('::error', out)
        self.assertIn('POSTIZ_API_KEY', out)
        self.assertIn('Settings > Public API', out)
        self.assertIn('2026-11-22 09:22 ET', out)
        self.assert_no_secrets(out)

    def test_rate_limit_and_server_errors_skip_cleanly(self):
        for status, words in ((429, 'rate limit'), (503, 'server error'), (404, 'path changed'), (403, '403')):
            with self.subTest(status=status):
                code, out = self._main_with_postiz_error(self._http_error(status))
                self.assertEqual(code, 0)
                self.assertIn('::warning', out)
                self.assertNotIn('::error', out)
                self.assertIn(f'postiz: HTTPError {status}', out)
                self.assertIn(words, out)
                self.assert_no_secrets(out)

    def test_network_and_shape_errors_skip_cleanly(self):
        for exc, label in ((urllib.error.URLError('down'), 'postiz: URLError'),
                           (ValueError('bad'), 'postiz: ValueError'),
                           (TimeoutError(), 'postiz: TimeoutError')):
            with self.subTest(label=label):
                code, out = self._main_with_postiz_error(exc)
                self.assertEqual(code, 0)
                self.assertIn('::warning', out)
                self.assertNotIn('::error', out)
                self.assertIn(label, out)

    def test_workflow_does_not_swallow_the_failure(self):
        wf = (Path(__file__).resolve().parent.parent / '.github' / 'workflows' / 'live-refresh.yml').read_text(encoding='utf-8')
        self.assertNotIn('continue-on-error', wf)
        self.assertNotIn('live-refresh.py ||', wf)
        self.assertNotIn('live-refresh.py; true', wf)


if __name__ == '__main__':
    unittest.main()
