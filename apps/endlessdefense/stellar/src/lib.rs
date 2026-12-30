//! The smallest Flyby app: one counter per user, plus a high score that a
//! session updates through an action.
#![no_std]

use flyby_stellar::{record, HubClient};
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype,
    xdr::{FromXdr, ToXdr},
    Address, Bytes, BytesN, Env,
};

pub mod record;
use record::Count;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Error {
    /// The counter is away on a session.
    Delegated = 1,
    BadState = 2,
    NotAllowed = 3,
    /// The owner has not chosen a session yet.
    NoSession = 4,
    GoesDown = 5,
}

#[contracttype]
enum Key {
    Hub,
    Owner,
    /// The operator and the contract on its session that runs the counters.
    Session,
    Count(Address),
    HighScore,
}

#[contract]
pub struct Counter;

#[contractimpl]
impl Counter {
    pub fn __constructor(env: Env, hub: Address, owner: Address) {
        env.storage().instance().set(&Key::Hub, &hub);
        env.storage().instance().set(&Key::Owner, &owner);
    }

    /// Chooses where counters go. Not up to the user: whoever runs the session
    /// decides what the counters and the high score become.
    pub fn set_session(env: Env, operator: u32, engine_app: BytesN<32>) {
        let owner: Address = env.storage().instance().get(&Key::Owner).unwrap();
        owner.require_auth();
        env.storage()
            .instance()
            .set(&Key::Session, &(operator, engine_app));
    }

    pub fn increment(env: Env, user: Address) -> Result<u64, Error> {
        user.require_auth();
        if is_delegated(&env, &user) {
            return Err(Error::Delegated);
        }
        let mut count = stored(&env, &user);
        count.add(1);
        env.storage().persistent().set(&Key::Count(user), &count);
        Ok(count.total)
    }

    /// Hands the counter to a session, where `player` may add to it.
    pub fn delegate(env: Env, user: Address, player: BytesN<32>) -> Result<u64, Error> {
        user.require_auth();
        let (operator, engine_app): (u32, BytesN<32>) = env
            .storage()
            .instance()
            .get(&Key::Session)
            .ok_or(Error::NoSession)?;
        let state = stored(&env, &user).to_state(&env);
        Ok(hub(&env).delegate_checked(
            &env.current_contract_address(),
            &user.to_xdr(&env),
            &state,
            &operator,
            &engine_app,
            &player.into(),
        ))
    }

    pub fn request_undelegation(env: Env, user: Address) -> u32 {
        user.require_auth();
        hub(&env).request_undelegation(&env.current_contract_address(), &user.to_xdr(&env))
    }

    pub fn rollback(env: Env, user: Address) -> Result<u64, Error> {
        user.require_auth();
        let state = hub(&env).rollback(&env.current_contract_address(), &user.clone().to_xdr(&env));
        let count = decode(&state)?;
        env.storage().persistent().set(&Key::Count(user), &count);
        Ok(count.total)
    }

    /// The record on Stellar: the last committed one while on a session.
    pub fn record(env: Env, user: Address) -> Result<Count, Error> {
        let key = user.clone().to_xdr(&env);
        match hub(&env).record(&env.current_contract_address(), &key) {
            Some(record) => decode(&record.state),
            None => Ok(stored(&env, &user)),
        }
    }

    pub fn count(env: Env, user: Address) -> Result<u64, Error> {
        Ok(Self::record(env, user)?.total)
    }

    pub fn high_score(env: Env) -> u64 {
        env.storage().instance().get(&Key::HighScore).unwrap_or(0)
    }

    /// The rule that Stellar holds a session to: a count never goes down.
    pub fn flyby_check(_env: Env, _key: Bytes, old: Bytes, new: Bytes) -> Result<(), Error> {
        if decode(&new)?.total < decode(&old)?.total {
            return Err(Error::GoesDown);
        }
        Ok(())
    }

    pub fn flyby_undelegate(env: Env, key: Bytes, state: Bytes) -> Result<(), Error> {
        only_hub(&env);
        let user = Address::from_xdr(&env, &key).map_err(|_| Error::BadState)?;
        env.storage()
            .persistent()
            .set(&Key::Count(user), &decode(&state)?);
        Ok(())
    }

    pub fn flyby_action(env: Env, app: Address, data: Bytes) -> Result<(), Error> {
        only_hub(&env);
        if app != env.current_contract_address() {
            return Err(Error::NotAllowed);
        }
        let score = decode(&data)?.total;
        if score > Self::high_score(env.clone()) {
            env.storage().instance().set(&Key::HighScore, &score);
        }
        Ok(())
    }
}

/// For what the hub calls. It keeps this contract no longer, as that would cost more than an operator pays for a commit.
fn only_hub(env: &Env) {
    let hub: Address = env.storage().instance().get(&Key::Hub).unwrap();
    hub.require_auth();
}

fn hub(env: &Env) -> HubClient<'_> {
    let storage = env.storage().instance();
    // Stellar archives a contract nobody renews: this gives it 30 more days.
    storage.extend_ttl(518_400 / 2, 518_400);
    let address: Address = storage.get(&Key::Hub).unwrap();
    HubClient::new(env, &address)
}

fn is_delegated(env: &Env, user: &Address) -> bool {
    hub(env)
        .record(&env.current_contract_address(), &user.to_xdr(env))
        .is_some()
}

fn stored(env: &Env, user: &Address) -> Count {
    env.storage()
        .persistent()
        .get(&Key::Count(user.clone()))
        .unwrap_or_else(Count::new)
}

fn decode(state: &Bytes) -> Result<Count, Error> {
    Count::from_state(state).ok_or(Error::BadState)
}

#[cfg(test)]
mod test;
