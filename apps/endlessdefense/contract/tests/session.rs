//! The port, the token and the counter working together on one session.

use ::endlessdefense::{Config, CounterClient, CounterError, record::Count};
use flyby_engine::*;
use flyby_token::{ERC20Client, ERC20Error};
use thruput_sdk::*;

const HOME: StellarAddress = StellarAddress::Contract([7; 32]);
const XLM: StellarAddress = StellarAddress::Contract([8; 32]);

fn who(name: &str) -> ContractAddress {
    ContractAddress::named(name)
}

fn port() -> FlybyPortClient {
    FlybyPortClient::new(&who("port"))
}

fn counter() -> CounterClient {
    CounterClient::new(&who("counter"))
}

fn token() -> ERC20Client {
    ERC20Client::new(&who("token"))
}

fn counted(total: u64) -> State {
    let mut count = Count::new();
    count.add(total);
    count.to_state()
}

fn key() -> Key {
    [1, 2, 3].as_slice().try_into().unwrap()
}

struct Session(TestEnvironmentHandle);

impl Session {
    fn new() -> Self {
        let env = TestEnvironment::no_cost();
        flyby_port::register_mock_contract(&env).deploy_contract_to(&who("port"));
        flyby_token::register_mock_contract(&env).deploy_contract_to(&who("token"));
        ::endlessdefense::register_mock_contract(&env).deploy_contract_to(&who("counter"));
        let s = Session(env);
        s.run("operator", || {
            port().initialize(&who("operator"));
            token().initialize(&who("port"));
            counter().initialize(&Config {
                port: Address::new(who("port")),
                home: HOME,
                tasks: Address::new(who("tasks")),
                random: Address::new(who("random")),
            });
        })
        .assert_success();
        s.next_block();
        s.run("operator", || port().add_token(&XLM, &who("token")))
            .assert_success();
        s.next_block();
        s
    }

    /// Runs `f` as `caller` in the current block.
    fn run<R: xdr::WriteXDR + 'static>(
        &self,
        caller: &str,
        f: impl FnOnce() -> R + std::panic::UnwindSafe + 'static,
    ) -> TransactResult {
        self.0.transact(|tx| tx.call(&who(caller)).run(f))
    }

    fn next_block(&self) {
        self.0.advance_block();
    }

    fn receive(&self, arrival: u64, app: StellarAddress, count: u64) -> TransactResult {
        self.run("operator", move || {
            let player = who("alice");
            let data = player.as_slice().try_into().unwrap();
            port().receive(arrival, &who("counter"), &app, key(), counted(count), data)
        })
    }

    fn credit(&self, arrival: u64, amount: i128) -> TransactResult {
        self.run("operator", move || {
            port().credit(arrival, &XLM, &who("alice"), amount)
        })
    }

    fn increment(&self) -> TransactResult {
        self.run("alice", || counter().increment(1))
    }

    fn count(&self) -> i128 {
        self.run("alice", || counter().count(1)).assert_return_as()
    }

    fn balance(&self, name: &'static str) -> i128 {
        self.run("alice", move || token().get_balance_of(&who(name)))
            .assert_return_as()
    }

    fn next_arrival(&self) -> u64 {
        self.run("alice", || port().next_arrival())
            .assert_return_as()
    }
}

/// Commits as the gateway reads them, long states put back together.
fn commits(result: &TransactResult) -> Vec<(u64, u64, State, bool)> {
    let mut state: Vec<u8> = result
        .filter_events::<StateEvent>(&who("port"))
        .iter()
        .flat_map(|e| e.payload().part.as_slice().to_vec())
        .collect();
    result
        .filter_events::<CommitEvent>(&who("port"))
        .iter()
        .map(|e| {
            let c = e.payload();
            assert_eq!(c.app, HOME);
            state.extend_from_slice(c.state.as_slice());
            let state = std::mem::take(&mut state);
            let id = e.topic(1).unwrap().as_ref()[24..].try_into().unwrap();
            (
                u64::from_be_bytes(id),
                c.number,
                state.as_slice().try_into().unwrap(),
                c.release,
            )
        })
        .collect()
}

fn totals(result: &TransactResult) -> Vec<(u64, u64, u64, bool)> {
    commits(result)
        .into_iter()
        .map(|(id, number, state, release)| {
            let count = Count::from_state(&state).unwrap();
            (id, number, count.total, release)
        })
        .collect()
}

#[test]
fn a_record_runs_commits_and_goes_home() {
    let s = Session::new();
    s.receive(1, HOME, 5).assert_success();
    s.next_block();
    for _ in 0..20 {
        s.increment().assert_success();
    }
    s.next_block();
    assert_eq!(s.count(), 25);

    let saved = s.run("alice", || counter().commit(1));
    saved.assert_success();
    assert_eq!(totals(&saved), [(1, 1, 25, false)]);
    assert_eq!(saved.filter_events::<ActionEvent>(&who("port")).len(), 1);
    s.next_block();

    s.increment().assert_success();
    s.next_block();
    let gone = s.run("operator", || {
        FlybyAppClient::new(&who("counter")).flyby_release(1)
    });
    gone.assert_success();
    assert_eq!(totals(&gone), [(1, 2, 26, true)]);
    s.next_block();
    s.increment().assert_abort();
    s.run("alice", || counter().commit(1)).assert_abort();
    let left = s.run("alice", || port().delegation(1));
    assert_eq!(left.assert_return_as::<Option<Delegation>>(), None);
}

#[test]
fn a_count_at_its_limit_stays_there_and_still_goes_home() {
    let s = Session::new();
    s.receive(1, HOME, u64::MAX).assert_success();
    s.next_block();
    s.increment().assert_success();
    s.next_block();
    let gone = s.run("operator", || {
        FlybyAppClient::new(&who("counter")).flyby_release(1)
    });
    assert_eq!(totals(&gone), [(1, 1, u64::MAX, true)]);
}

#[test]
fn an_increment_cannot_be_lost_to_a_release_in_its_block() {
    let s = Session::new();
    s.receive(1, HOME, 5).assert_success();
    s.next_block();
    s.run("alice", || {
        FlybyAppClient::new(&who("counter")).flyby_release(1)
    })
    .assert_success();
    assert!(!s.increment().is_success());
}

#[test]
fn an_increment_in_the_block_of_a_commit_is_not_left_out_of_it() {
    for increment_first in [true, false] {
        let s = Session::new();
        s.receive(1, HOME, 5).assert_success();
        s.next_block();
        // The high score goes to Stellar with a commit only, so what a commit leaves out would be missing there.
        let commit = || s.run("alice", || counter().commit(1));
        let score = |saved: &TransactResult| {
            let offers = saved.filter_events::<ActionEvent>(&who("port"));
            let data = offers[0].payload().data.as_slice().try_into().unwrap();
            Count::from_state(&data).unwrap().total
        };
        if increment_first {
            s.increment().assert_success();
            assert!(!commit().is_success());
        } else {
            let saved = commit();
            assert_eq!((totals(&saved)[0].2, score(&saved)), (5, 5));
            assert!(!s.increment().is_success());
            s.next_block();
            s.increment().assert_success();
        }
        s.next_block();
        let saved = commit();
        assert_eq!((totals(&saved)[0].2, score(&saved)), (6, 6));
        s.next_block();
        // The count goes on from there.
        s.increment().assert_success();
        s.next_block();
        assert_eq!(s.count(), 7);
    }
}

#[test]
fn two_commits_in_a_block_cannot_share_a_number() {
    let s = Session::new();
    s.receive(1, HOME, 5).assert_success();
    s.next_block();
    s.run("alice", || counter().commit(1)).assert_success();
    assert!(!s.run("alice", || counter().commit(1)).is_success());
    s.next_block();
    let second = s.run("alice", || counter().commit(1));
    assert_eq!(commits(&second)[0].1, 2);
}

#[test]
fn arrivals_are_taken_once_and_in_order() {
    let s = Session::new();
    s.credit(2, 100).assert_abort();
    s.credit(1, 100).assert_success();
    assert!(!s.credit(1, 100).is_success());
    s.next_block();
    s.credit(1, 100).assert_abort();
    s.receive(1, HOME, 5).assert_abort();
    s.receive(2, HOME, 5).assert_success();
    s.next_block();
    assert_eq!((s.balance("alice"), s.next_arrival()), (100, 3));
}

#[test]
fn a_deferred_arrival_lets_others_pass_and_is_taken_once() {
    let s = Session::new();
    let defer = |arrival| s.run("operator", move || port().defer(arrival));
    s.run("alice", || port().defer(1)).assert_abort();
    defer(2).assert_abort();
    defer(1).assert_success();
    s.next_block();
    defer(1).assert_abort();
    s.credit(2, 100).assert_success();
    s.next_block();
    s.receive(1, HOME, 5).assert_success();
    assert!(!s.receive(1, HOME, 5).is_success());
    s.next_block();
    s.receive(1, HOME, 5).assert_abort();
    s.run("operator", || port().refuse(1, &HOME, key(), counted(5)))
        .assert_abort();
    assert_eq!((s.count(), s.next_arrival()), (5, 3));
}

#[test]
fn a_record_its_app_will_not_take_goes_straight_back() {
    let s = Session::new();
    let stranger = StellarAddress::Contract([9; 32]);
    let refused = s.receive(1, stranger, 5);
    assert_eq!(
        refused.assert_abort_as::<CounterError>(),
        CounterError::Stranger
    );
    s.next_block();
    assert_eq!(s.next_arrival(), 1);

    let back = s.run("operator", || port().refuse(1, &HOME, key(), counted(5)));
    back.assert_success();
    assert_eq!(commits(&back), [(1, 1, counted(5), true)]);
    s.next_block();
    assert_eq!(s.next_arrival(), 2);
}

#[test]
fn only_the_right_caller_gets_through() {
    let s = Session::new();
    s.receive(1, HOME, 5).assert_success();
    s.next_block();
    let port_refuses =
        |r: TransactResult, e: PortError| assert_eq!(r.assert_abort_as::<PortError>(), e);
    port_refuses(
        s.run("mallory", || port().commit(1, counted(999))),
        PortError::NotYourRecord,
    );
    port_refuses(
        s.run("mallory", || port().release(1, counted(999))),
        PortError::NotYourRecord,
    );
    port_refuses(
        s.run("mallory", || port().act(1, &HOME, Data::default())),
        PortError::NotYourRecord,
    );
    port_refuses(
        s.run("mallory", || port().credit(2, &XLM, &who("mallory"), 999)),
        PortError::NotOperator,
    );
    port_refuses(
        s.run("mallory", || port().add_token(&XLM, &who("mallory"))),
        PortError::NotOperator,
    );
    port_refuses(
        s.run("mallory", || port().initialize(&who("mallory"))),
        PortError::AlreadyInitialized,
    );
    s.run("mallory", || token().mint(&who("mallory"), 999))
        .assert_abort();
    s.run("mallory", || counter().increment(1)).assert_abort();
    s.run("mallory", || counter().commit(1)).assert_abort();
    s.run("mallory", || {
        FlybyAppClient::new(&who("counter")).flyby_release(1)
    })
    .assert_abort();
    s.run("mallory", || {
        FlybyAppClient::new(&who("counter")).flyby_receive(
            2,
            &HOME,
            key(),
            counted(999),
            Data::default(),
        )
    })
    .assert_abort();
}

fn exit(s: &Session, to: StellarAddress, amount: i128) -> TransactResult {
    s.run("alice", move || {
        FlybyTokenClient::new(&who("token")).exit(&to, amount)
    })
}

fn exit_total(r: &TransactResult) -> i128 {
    r.assert_success();
    r.filter_events::<ExitEvent>(&who("token"))[0]
        .payload()
        .total
}

#[test]
fn exits_burn_first_and_add_up_per_destination() {
    let s = Session::new();
    let (a, b) = (
        StellarAddress::Account([1; 32]),
        StellarAddress::Account([2; 32]),
    );
    s.credit(1, 100).assert_success();
    s.next_block();
    assert_eq!(exit_total(&exit(&s, a, 30)), 30);
    s.next_block();
    assert_eq!(exit_total(&exit(&s, b, 20)), 20);
    s.next_block();
    assert_eq!(exit_total(&exit(&s, a, 10)), 40);
    s.next_block();
    assert_eq!(s.balance("alice"), 40);
    assert_eq!(
        exit(&s, a, 41).assert_abort_as::<ERC20Error>(),
        ERC20Error::TooLarge
    );
    exit(&s, a, 0).assert_abort();
    exit(&s, a, -5).assert_abort();
    let supply = s.run("alice", || token().total_supply());
    assert_eq!(supply.assert_return_as::<i128>(), 40);
}

#[test]
fn a_block_cannot_exit_the_same_tokens_twice() {
    let s = Session::new();
    s.credit(1, 100).assert_success();
    s.next_block();
    let (a, b) = (
        StellarAddress::Account([1; 32]),
        StellarAddress::Account([2; 32]),
    );
    exit(&s, a, 60).assert_success();
    assert!(!exit(&s, a, 10).is_success(), "same total twice");
    assert!(!exit(&s, b, 60).is_success(), "more than the balance");
    s.next_block();
    assert_eq!(s.balance("alice"), 40);
}

#[test]
fn tokens_move_like_any_other_on_the_engine() {
    let s = Session::new();
    s.credit(1, 100).assert_success();
    s.next_block();
    s.run("alice", || {
        token().transfer(&who("bob"), 30);
        token().adjust_allowance(&who("carol"), 25);
    })
    .assert_success();
    s.next_block();
    let pull = |amount| {
        s.run("carol", move || {
            token().transfer_from(&who("alice"), &who("carol"), amount)
        })
    };
    pull(26).assert_abort();
    pull(-1).assert_abort();
    pull(25).assert_success();
    s.run("bob", || token().transfer(&who("alice"), -5))
        .assert_abort();
    s.next_block();
    assert_eq!(
        (s.balance("alice"), s.balance("bob"), s.balance("carol")),
        (45, 30, 25)
    );
    // It would take the balance with it.
    s.run("bob", || token().delete_balance()).assert_abort();
    s.run("dave", || token().delete_balance()).assert_success();
}

#[test]
fn only_the_services_call_back() {
    let s = Session::new();
    s.receive(1, HOME, 5).assert_success();
    s.next_block();
    let tick = || FlybyTickClient::new(&who("counter")).flyby_tick(1);
    let roll = || FlybyRandomAppClient::new(&who("counter")).flyby_random(1, [0; 32]);
    for wrong in ["alice", "operator"] {
        let result = s.run(wrong, tick);
        assert_eq!(
            result.assert_abort_as::<CounterError>(),
            CounterError::NotAllowed
        );
        let result = s.run(wrong, roll);
        assert_eq!(
            result.assert_abort_as::<CounterError>(),
            CounterError::NotAllowed
        );
    }
    s.run("tasks", tick).assert_success();
    s.run("random", roll).assert_success();
    s.next_block();
    let count = s.run("alice", || counter().count(1));
    assert_eq!(count.assert_return_as::<i128>(), 7);
}

#[test]
fn the_largest_record_can_be_sent_home() {
    let s = Session::new();
    for (i, size) in [0, 767, 768, 769, 1536, 4096].into_iter().enumerate() {
        let arrival = i as u64 + 1;
        let state: Vec<u8> = (0..size).map(|n| n as u8).collect();
        let sent: State = state.as_slice().try_into().unwrap();
        let expected = sent.clone();
        let result = s.run("operator", move || {
            let key = [7; 128].as_slice().try_into().unwrap();
            port().refuse(arrival, &HOME, key, sent)
        });
        result.assert_success();
        assert_eq!(commits(&result), [(arrival, 1, expected, true)]);
        s.next_block();
    }
}

/// What the port says of an arrival has to be enough to compare it with the hub's word.
#[test]
fn arrivals_say_what_they_brought() {
    use thruput_sdk::crypto::sha256;
    let s = Session::new();
    let hash = |state: State| {
        s.run("anyone", move || *sha256(state.as_slice()))
            .assert_return_as::<[u8; 32]>()
    };
    let received = |r: TransactResult| {
        let events = r.filter_events::<ReceiveEvent>(&who("port"));
        assert_eq!(events.len(), 1);
        let e = events[0].payload();
        (e.engine_app, e.app, e.key.clone(), e.state, e.data)
    };
    let there = received(s.receive(1, HOME, 5));
    let player = who("alice");
    let data = s.run("anyone", move || *sha256(player.as_slice()));
    let data = data.assert_return_as::<[u8; 32]>();
    let state = hash(counted(5));
    assert_eq!(there, (who("counter"), HOME, key(), state, data));
    s.next_block();
    let back = received(s.run("operator", || port().refuse(2, &HOME, key(), counted(6))));
    let state = hash(counted(6));
    assert_eq!(
        back,
        (who("port"), HOME, key(), state, hash(State::default()))
    );
    s.next_block();
    let credited = s.credit(3, 70);
    let events = credited.filter_events::<CreditEvent>(&who("port"));
    let credit = events[0].payload();
    assert_eq!((credit.stellar, credit.token), (XLM, who("token")));
    assert_eq!((credit.player, credit.amount), (who("alice"), 70));
}
